//! Mail message types and transport selection, mirroring the TypeScript API mailer.
//!
//! The Rust core only ships the Cloudflare transport. The `log` transport needs
//! the server's logger, and `smtp` waits for the API port.

use std::fmt;

use crate::cloudflare::{
    CloudflareClient, CloudflareConfig, CloudflareConfigError, CloudflareError, SendEmailRequest,
};

pub const DEFAULT_MAIL_FROM: &str = "Tallyline <no-reply@tallyline.invalid>";

const TRANSPORT_VAR: &str = "MAIL_TRANSPORT";
const FROM_VAR: &str = "MAIL_FROM";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MailTransport {
    Log,
    Cloudflare,
}

/// Kinds carried by `MailMessage` in `apps/api/src/services/mailer.ts`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MailKind {
    PasswordReset,
    PasswordChanged,
    EmailVerify,
    ReporterReply,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MailMessage {
    pub kind: MailKind,
    pub to: String,
    pub subject: String,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct MailSettings {
    pub transport: MailTransport,
    pub from: String,
    cloudflare: Option<CloudflareConfig>,
}

impl MailSettings {
    pub fn cloudflare(&self) -> Option<&CloudflareConfig> {
        self.cloudflare.as_ref()
    }
}

#[derive(Debug)]
pub enum MailConfigError {
    MissingCloudflareVars { missing: CloudflareConfigError },
    UnsupportedTransport { value: String },
    UnknownTransport { value: String },
}

impl fmt::Display for MailConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingCloudflareVars { .. } => write!(
                f,
                "MAIL_TRANSPORT=cloudflare requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN"
            ),
            Self::UnsupportedTransport { value } => {
                write!(
                    f,
                    "MAIL_TRANSPORT={value} is not supported yet (log, cloudflare)"
                )
            }
            Self::UnknownTransport { value } => {
                write!(f, "unknown MAIL_TRANSPORT '{value}' (log, cloudflare)")
            }
        }
    }
}

impl std::error::Error for MailConfigError {}

/// Picks the transport the same way `createMailer` does in the TypeScript API.
pub fn mail_settings_from(
    get: impl Fn(&str) -> Option<String>,
) -> Result<MailSettings, MailConfigError> {
    let transport = get(TRANSPORT_VAR)
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    let from = get(FROM_VAR)
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| DEFAULT_MAIL_FROM.to_string());

    match transport.as_str() {
        "" | "log" => Ok(MailSettings {
            transport: MailTransport::Log,
            from,
            cloudflare: None,
        }),
        "cloudflare" => {
            let config = CloudflareConfig::from_vars(&get)
                .map_err(|missing| MailConfigError::MissingCloudflareVars { missing })?;
            Ok(MailSettings {
                transport: MailTransport::Cloudflare,
                from,
                cloudflare: Some(config),
            })
        }
        "smtp" => Err(MailConfigError::UnsupportedTransport { value: transport }),
        _ => Err(MailConfigError::UnknownTransport { value: transport }),
    }
}

/// Extracts the bare address from `Name <addr>`; mirrors `addressOf` in the TypeScript mailer.
pub fn address_of(value: &str) -> &str {
    let bracketed = value.find('<').and_then(|start| {
        let rest = &value[start + 1..];
        rest.find('>')
            .filter(|&end| end > 0)
            .map(|end| &rest[..end])
    });
    bracketed.unwrap_or(value).trim()
}

pub struct CloudflareMailer {
    client: CloudflareClient,
    from: String,
}

impl CloudflareMailer {
    pub fn new(client: CloudflareClient, from: impl Into<String>) -> Self {
        Self {
            client,
            from: from.into(),
        }
    }

    pub async fn send(&self, message: &MailMessage) -> Result<(), CloudflareError> {
        self.client
            .send_email(&SendEmailRequest {
                to: message.to.clone(),
                from: address_of(&self.from).to_string(),
                subject: message.subject.clone(),
                text: message.text.clone(),
                html: None,
            })
            .await
    }
}
