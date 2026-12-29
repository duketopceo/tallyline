//! Thin Cloudflare API client for the endpoints Tallyline calls.
//!
//! Only the Email Sending REST endpoint is implemented. Management planes
//! (DNS, Tunnel, Workers, R2) stay out of this module until a Tallyline
//! feature actually calls them.

use std::fmt;
use std::time::Duration;

use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use serde::{Deserialize, Serialize};

pub const DEFAULT_BASE_URL: &str = "https://api.cloudflare.com/client/v4";
pub const DEFAULT_TIMEOUT: Duration = Duration::from_secs(15);

const ACCOUNT_ID_VAR: &str = "CLOUDFLARE_ACCOUNT_ID";
const API_TOKEN_VAR: &str = "CLOUDFLARE_EMAIL_API_TOKEN";

/// Bearer token that never prints its value through `Debug`.
#[derive(Clone, PartialEq, Eq)]
pub struct ApiToken(String);

impl ApiToken {
    pub fn new(raw: impl Into<String>) -> Self {
        Self(raw.into())
    }

    pub(crate) fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for ApiToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("ApiToken(***)")
    }
}

/// Cloudflare credentials plus transport settings.
#[derive(Clone, Debug)]
pub struct CloudflareConfig {
    pub account_id: String,
    pub api_token: ApiToken,
    pub base_url: String,
    pub timeout: Duration,
}

impl CloudflareConfig {
    pub fn new(
        account_id: impl Into<String>,
        api_token: impl Into<String>,
    ) -> Result<Self, CloudflareConfigError> {
        let mut missing = Vec::new();
        let account_id = account_id.into().trim().to_string();
        let api_token = api_token.into().trim().to_string();
        if account_id.is_empty() {
            missing.push(ACCOUNT_ID_VAR);
        }
        if api_token.is_empty() {
            missing.push(API_TOKEN_VAR);
        }
        if !missing.is_empty() {
            return Err(CloudflareConfigError { vars: missing });
        }
        Ok(Self {
            account_id,
            api_token: ApiToken::new(api_token),
            base_url: DEFAULT_BASE_URL.to_string(),
            timeout: DEFAULT_TIMEOUT,
        })
    }

    pub fn from_vars(get: impl Fn(&str) -> Option<String>) -> Result<Self, CloudflareConfigError> {
        Self::new(
            get(ACCOUNT_ID_VAR).unwrap_or_default(),
            get(API_TOKEN_VAR).unwrap_or_default(),
        )
    }

    pub fn with_base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = base_url.into().trim_end_matches('/').to_string();
        self
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }
}

/// Names every missing or empty Cloudflare setting in one error.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CloudflareConfigError {
    vars: Vec<&'static str>,
}

impl CloudflareConfigError {
    pub fn missing(&self) -> &[&'static str] {
        &self.vars
    }
}

impl fmt::Display for CloudflareConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} must be set and non-empty", self.vars.join(" and "))
    }
}

impl std::error::Error for CloudflareConfigError {}

/// What Tallyline does about a Cloudflare rejection.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApiErrorKind {
    /// 10206 sending_not_ready: sender or domain still warming up. Retry later.
    NotReady,
    /// 10004 throttled: rate or daily limit reached. Retry later.
    Throttled,
    /// 10101 unauthorized: token rejected. Fix configuration.
    Unauthorized,
    /// 10102 forbidden: token lacks permission or account mismatch. Fix configuration.
    Forbidden,
    /// 10205 recipient_suppressed: address is on the suppression list. Do not retry.
    SuppressedRecipient,
    /// Any other Cloudflare error code.
    Other,
}

impl ApiErrorKind {
    fn from_code(code: u32) -> Self {
        match code {
            10206 => Self::NotReady,
            10004 => Self::Throttled,
            10101 => Self::Unauthorized,
            10102 => Self::Forbidden,
            10205 => Self::SuppressedRecipient,
            _ => Self::Other,
        }
    }

    /// The same request may succeed later without any change.
    pub fn is_retryable(self) -> bool {
        matches!(self, Self::NotReady | Self::Throttled)
    }

    /// Retrying will not help until the token or account setup changes.
    pub fn is_config_error(self) -> bool {
        matches!(self, Self::Unauthorized | Self::Forbidden)
    }
}

#[derive(Debug, thiserror::Error)]
pub enum CloudflareError {
    #[error("cloudflare request failed: {0}")]
    Transport(#[from] reqwest::Error),
    #[error("cloudflare returned HTTP {status}: code {code:?} ({kind:?}): {message}")]
    Api {
        status: u16,
        code: Option<u32>,
        message: String,
        kind: ApiErrorKind,
    },
    #[error("cloudflare returned HTTP {status} without a parseable error body")]
    UnexpectedStatus { status: u16 },
    #[error("cloudflare reported success=false without an error entry")]
    Rejected,
    #[error("cloudflare returned HTTP {0} with a non-JSON body")]
    Response(u16),
}

/// Body of `POST /accounts/{account_id}/email/sending/send`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SendEmailRequest {
    pub to: String,
    pub from: String,
    pub subject: String,
    pub text: String,
    pub html: Option<String>,
}

#[derive(Serialize)]
struct SendEmailBody<'a> {
    to: &'a str,
    from: &'a str,
    subject: &'a str,
    text: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    html: Option<&'a str>,
}

#[derive(Deserialize)]
struct Envelope {
    success: bool,
    #[serde(default)]
    errors: Vec<ApiErrorEntry>,
}

#[derive(Deserialize)]
struct ApiErrorEntry {
    code: u32,
    #[serde(default)]
    message: String,
}

pub struct CloudflareClient {
    http: reqwest::Client,
    config: CloudflareConfig,
}

impl CloudflareClient {
    pub fn new(config: CloudflareConfig) -> Result<Self, CloudflareError> {
        let http = reqwest::Client::builder()
            .timeout(config.timeout)
            .build()
            .map_err(CloudflareError::Transport)?;
        Ok(Self { http, config })
    }

    /// Sends one email. Never retries: Cloudflare documents no idempotency key,
    /// so a retry after an ambiguous timeout could deliver twice.
    pub async fn send_email(&self, request: &SendEmailRequest) -> Result<(), CloudflareError> {
        let url = format!(
            "{}/accounts/{}/email/sending/send",
            self.config.base_url,
            utf8_percent_encode(&self.config.account_id, NON_ALPHANUMERIC)
        );
        let body = SendEmailBody {
            to: &request.to,
            from: &request.from,
            subject: &request.subject,
            text: &request.text,
            html: request.html.as_deref(),
        };
        let response = self
            .http
            .post(url)
            .bearer_auth(self.config.api_token.expose())
            .json(&body)
            .send()
            .await
            .map_err(CloudflareError::Transport)?;
        let status = response.status().as_u16();
        let is_success_status = (200..300).contains(&status);
        let text = response.text().await.map_err(CloudflareError::Transport)?;

        match serde_json::from_str::<Envelope>(&text) {
            Ok(envelope) => {
                if is_success_status && envelope.success {
                    return Ok(());
                }
                if let Some(first) = envelope.errors.first() {
                    return Err(CloudflareError::Api {
                        status,
                        code: Some(first.code),
                        message: first.message.clone(),
                        kind: ApiErrorKind::from_code(first.code),
                    });
                }
                if is_success_status {
                    Err(CloudflareError::Rejected)
                } else {
                    Err(CloudflareError::UnexpectedStatus { status })
                }
            }
            // Body text is dropped on purpose: an error page can echo the recipient.
            Err(_) if is_success_status => Err(CloudflareError::Response(status)),
            Err(_) => Err(CloudflareError::UnexpectedStatus { status }),
        }
    }
}
