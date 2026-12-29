use std::collections::HashMap;

use serde_json::json;
use tallyline_core::cloudflare::{CloudflareClient, CloudflareConfig};
use tallyline_core::mail::{
    CloudflareMailer, MailConfigError, MailKind, MailMessage, MailTransport, mail_settings_from,
};
use wiremock::matchers::{body_json, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

fn vars(pairs: &[(&str, &str)]) -> HashMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

fn settings(pairs: &[(&str, &str)]) -> Result<tallyline_core::mail::MailSettings, MailConfigError> {
    let map = vars(pairs);
    mail_settings_from(|k| map.get(k).cloned())
}

#[test]
fn defaults_to_log_transport_with_default_sender() {
    let s = settings(&[]).expect("log transport");
    assert_eq!(s.transport, MailTransport::Log);
    assert_eq!(s.from, "Tallyline <no-reply@tallyline.invalid>");
    assert!(s.cloudflare().is_none());
}

#[test]
fn log_transport_ignores_cloudflare_vars() {
    let s = settings(&[
        ("MAIL_TRANSPORT", " LOG "),
        ("MAIL_FROM", "Ops <ops@example.com>"),
    ])
    .expect("log transport");
    assert_eq!(s.transport, MailTransport::Log);
    assert_eq!(s.from, "Ops <ops@example.com>");
}

#[test]
fn cloudflare_transport_requires_both_cloudflare_vars() {
    let err = settings(&[("MAIL_TRANSPORT", "cloudflare")]).unwrap_err();
    assert_eq!(
        err.to_string(),
        "MAIL_TRANSPORT=cloudflare requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN"
    );
    assert!(matches!(err, MailConfigError::MissingCloudflareVars { .. }));
}

#[test]
fn cloudflare_transport_builds_settings() {
    let s = settings(&[
        ("MAIL_TRANSPORT", "cloudflare"),
        ("CLOUDFLARE_ACCOUNT_ID", "acct123"),
        ("CLOUDFLARE_EMAIL_API_TOKEN", "secret-token"),
    ])
    .expect("cloudflare transport");
    assert_eq!(s.transport, MailTransport::Cloudflare);
    let cf = s.cloudflare().expect("cloudflare config present");
    assert_eq!(cf.account_id, "acct123");
}

#[test]
fn smtp_transport_is_reported_as_not_supported_yet() {
    let err = settings(&[("MAIL_TRANSPORT", "smtp")]).unwrap_err();
    assert_eq!(
        err.to_string(),
        "MAIL_TRANSPORT=smtp is not supported yet (log, cloudflare)"
    );
    assert!(matches!(err, MailConfigError::UnsupportedTransport { .. }));
}

#[test]
fn unknown_transport_lists_supported_values() {
    let err = settings(&[("MAIL_TRANSPORT", "carrier-pigeon")]).unwrap_err();
    assert_eq!(
        err.to_string(),
        "unknown MAIL_TRANSPORT 'carrier-pigeon' (log, cloudflare)"
    );
    assert!(matches!(err, MailConfigError::UnknownTransport { .. }));
}

#[tokio::test]
async fn cloudflare_mailer_sends_stripped_sender_address() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/accounts/acct123/email/sending/send"))
        .and(body_json(json!({
            "to": "user@example.com",
            "from": "no-reply@tallyline.invalid",
            "subject": "Reset your password",
            "text": "Follow the link."
        })))
        .respond_with(ResponseTemplate::new(200).set_body_json(
            json!({ "success": true, "errors": [], "messages": [], "result": null }),
        ))
        .expect(1)
        .mount(&server)
        .await;

    let cfg = CloudflareConfig::new("acct123", "secret-token")
        .expect("valid")
        .with_base_url(server.uri());
    let mailer = CloudflareMailer::new(
        CloudflareClient::new(cfg).expect("client builds"),
        "Tallyline <no-reply@tallyline.invalid>",
    );
    let msg = MailMessage {
        kind: MailKind::PasswordReset,
        to: "user@example.com".into(),
        subject: "Reset your password".into(),
        text: "Follow the link.".into(),
    };
    mailer.send(&msg).await.expect("send succeeds");
}

#[tokio::test]
async fn failed_send_error_carries_no_recipient_body_or_token() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(403).set_body_json(json!({
            "success": false,
            "errors": [{ "code": 10102, "message": "email.sending.error.authentication.forbidden" }]
        })))
        .mount(&server)
        .await;

    let cfg = CloudflareConfig::new("acct123", "secret-token")
        .expect("valid")
        .with_base_url(server.uri());
    let mailer = CloudflareMailer::new(
        CloudflareClient::new(cfg).expect("client builds"),
        "Tallyline <no-reply@tallyline.invalid>",
    );
    let msg = MailMessage {
        kind: MailKind::PasswordReset,
        to: "user@example.com".into(),
        subject: "Reset your password".into(),
        text: "Follow the link.".into(),
    };
    let err = mailer.send(&msg).await.unwrap_err();
    let rendered = format!("{err} {err:?}");
    assert!(!rendered.contains("user@example.com"), "{rendered}");
    assert!(!rendered.contains("Follow the link."), "{rendered}");
    assert!(!rendered.contains("secret-token"), "{rendered}");
    assert!(rendered.contains("10102"), "{rendered}");
}

#[test]
fn address_of_matches_typescript_behaviour() {
    use tallyline_core::mail::address_of;
    assert_eq!(
        address_of("Tallyline <no-reply@tallyline.invalid>"),
        "no-reply@tallyline.invalid"
    );
    assert_eq!(address_of("  plain@example.com "), "plain@example.com");
    assert_eq!(address_of("Ops <ops@example.com>"), "ops@example.com");
}
