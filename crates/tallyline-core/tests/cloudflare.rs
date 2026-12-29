use std::collections::HashMap;
use std::time::Duration;

use serde_json::json;
use tallyline_core::cloudflare::{
    ApiErrorKind, CloudflareClient, CloudflareConfig, CloudflareError, SendEmailRequest,
};
use wiremock::matchers::{body_json, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

fn config(server: &MockServer) -> CloudflareConfig {
    CloudflareConfig::new("acct123", "test-token")
        .expect("valid config")
        .with_base_url(server.uri())
}

fn client(server: &MockServer) -> CloudflareClient {
    CloudflareClient::new(config(server)).expect("client builds")
}

fn request() -> SendEmailRequest {
    SendEmailRequest {
        to: "user@example.com".into(),
        from: "no-reply@tallyline.invalid".into(),
        subject: "Reset your password".into(),
        text: "Follow the link.".into(),
        html: None,
    }
}

fn success_body() -> serde_json::Value {
    json!({ "success": true, "errors": [], "messages": [], "result": null })
}

#[tokio::test]
async fn sends_bearer_authenticated_json_request() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/accounts/acct123/email/sending/send"))
        .and(header("authorization", "Bearer test-token"))
        .and(header("content-type", "application/json"))
        .and(body_json(json!({
            "to": "user@example.com",
            "from": "no-reply@tallyline.invalid",
            "subject": "Reset your password",
            "text": "Follow the link."
        })))
        .respond_with(ResponseTemplate::new(200).set_body_json(success_body()))
        .expect(1)
        .mount(&server)
        .await;

    let result = client(&server).send_email(&request()).await;
    assert!(result.is_ok(), "expected success, got {result:?}");
}

#[tokio::test]
async fn accepts_two_hundred_without_error_envelope_details() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_body_string("{\"success\":true}"))
        .expect(1)
        .mount(&server)
        .await;

    assert!(client(&server).send_email(&request()).await.is_ok());
}

#[tokio::test]
async fn success_false_without_errors_is_rejected() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "success": false })))
        .mount(&server)
        .await;

    let err = client(&server).send_email(&request()).await.unwrap_err();
    assert!(matches!(err, CloudflareError::Rejected), "got {err:?}");
}

#[tokio::test]
async fn success_false_with_error_uses_first_error_code() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "success": false,
            "errors": [
                { "code": 10205, "message": "email.sending.error.recipient.suppressed" },
                { "code": 10000, "message": "secondary" }
            ]
        })))
        .mount(&server)
        .await;

    let err = client(&server).send_email(&request()).await.unwrap_err();
    match err {
        CloudflareError::Api {
            status,
            code,
            message,
            kind,
        } => {
            assert_eq!(status, 200);
            assert_eq!(code, Some(10205));
            assert_eq!(message, "email.sending.error.recipient.suppressed");
            assert_eq!(kind, ApiErrorKind::SuppressedRecipient);
            assert!(!kind.is_retryable());
        }
        other => panic!("expected Api error, got {other:?}"),
    }
}

#[tokio::test]
async fn classifies_cloudflare_error_codes() {
    let cases: &[(u16, u32, ApiErrorKind, bool)] = &[
        (409, 10206, ApiErrorKind::NotReady, true),
        (429, 10004, ApiErrorKind::Throttled, true),
        (401, 10101, ApiErrorKind::Unauthorized, false),
        (403, 10102, ApiErrorKind::Forbidden, false),
        (400, 10205, ApiErrorKind::SuppressedRecipient, false),
        (400, 10001, ApiErrorKind::Other, false),
    ];

    for (status, code, expected_kind, retryable) in cases {
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .respond_with(ResponseTemplate::new(*status).set_body_json(json!({
                "success": false,
                "errors": [{ "code": code, "message": "error.body" }]
            })))
            .mount(&server)
            .await;

        let err = client(&server).send_email(&request()).await.unwrap_err();
        match err {
            CloudflareError::Api {
                status: s,
                code: c,
                kind,
                ..
            } => {
                assert_eq!(s, *status);
                assert_eq!(c, Some(*code));
                assert_eq!(kind, *expected_kind, "code {code}");
                assert_eq!(kind.is_retryable(), *retryable, "code {code}");
                assert_eq!(
                    kind.is_config_error(),
                    matches!(kind, ApiErrorKind::Unauthorized | ApiErrorKind::Forbidden),
                    "code {code}"
                );
            }
            other => panic!("code {code}: expected Api error, got {other:?}"),
        }
    }
}

#[tokio::test]
async fn non_json_error_status_is_reported_without_body() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(502).set_body_string("<html>Bad Gateway user@example.com</html>"),
        )
        .mount(&server)
        .await;

    let err = client(&server).send_email(&request()).await.unwrap_err();
    match err {
        CloudflareError::UnexpectedStatus { status } => assert_eq!(status, 502),
        other => panic!("expected UnexpectedStatus, got {other:?}"),
    }
    assert!(!format!("{err:?}").contains("user@example.com"));
}

#[tokio::test]
async fn non_json_success_status_is_a_response_error() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(200).set_body_string("<html>ok</html>"))
        .mount(&server)
        .await;

    let err = client(&server).send_email(&request()).await.unwrap_err();
    assert!(matches!(err, CloudflareError::Response(_)), "got {err:?}");
}

#[tokio::test]
async fn timeout_is_a_transport_error() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_delay(Duration::from_millis(500))
                .set_body_json(success_body()),
        )
        .mount(&server)
        .await;

    let short = config(&server).with_timeout(Duration::from_millis(50));
    let err = CloudflareClient::new(short)
        .expect("client builds")
        .send_email(&request())
        .await
        .unwrap_err();
    match err {
        CloudflareError::Transport(e) => assert!(e.is_timeout(), "expected timeout, got {e:?}"),
        other => panic!("expected Transport error, got {other:?}"),
    }
}

#[tokio::test]
async fn base_url_trailing_slash_and_account_id_are_normalised() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/accounts/acct%2F1/email/sending/send"))
        .respond_with(ResponseTemplate::new(200).set_body_json(success_body()))
        .expect(1)
        .mount(&server)
        .await;

    let cfg = CloudflareConfig::new("acct/1", "test-token")
        .expect("valid config")
        .with_base_url(format!("{}/", server.uri()));
    assert!(
        CloudflareClient::new(cfg)
            .expect("client builds")
            .send_email(&request())
            .await
            .is_ok()
    );
}

#[test]
fn config_reads_vars_and_reports_every_missing_name() {
    let empty = CloudflareConfig::from_vars(|_| None).unwrap_err();
    assert_eq!(
        empty.missing(),
        ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_EMAIL_API_TOKEN"]
    );
    let text = empty.to_string();
    assert!(text.contains("CLOUDFLARE_ACCOUNT_ID"), "{text}");
    assert!(text.contains("CLOUDFLARE_EMAIL_API_TOKEN"), "{text}");

    let mut vars = HashMap::new();
    vars.insert("CLOUDFLARE_ACCOUNT_ID", "acct123");
    vars.insert("CLOUDFLARE_EMAIL_API_TOKEN", "  ");
    let partial = CloudflareConfig::from_vars(|k| vars.get(k).map(|v| v.to_string())).unwrap_err();
    assert_eq!(partial.missing(), ["CLOUDFLARE_EMAIL_API_TOKEN"]);

    vars.insert("CLOUDFLARE_EMAIL_API_TOKEN", "secret-token");
    let cfg = CloudflareConfig::from_vars(|k| vars.get(k).map(|v| v.to_string())).expect("valid");
    assert_eq!(cfg.account_id, "acct123");
    assert_eq!(cfg.base_url, "https://api.cloudflare.com/client/v4");
    assert_eq!(cfg.timeout, Duration::from_secs(15));
}

#[test]
fn token_never_appears_in_debug_output() {
    let cfg = CloudflareConfig::new("acct123", "super-secret-token").expect("valid");
    let debug = format!("{cfg:?}");
    assert!(!debug.contains("super-secret-token"), "{debug}");
    assert!(debug.contains("acct123"), "{debug}");

    let err = CloudflareConfig::new("", "super-secret-token").unwrap_err();
    assert!(!format!("{err} {err:?}").contains("super-secret-token"));
}

#[tokio::test]
async fn sends_optional_html_body_when_present() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(body_json(json!({
            "to": "user@example.com",
            "from": "no-reply@tallyline.invalid",
            "subject": "Reset your password",
            "text": "Follow the link.",
            "html": "<p>Follow the link.</p>"
        })))
        .respond_with(ResponseTemplate::new(200).set_body_json(success_body()))
        .expect(1)
        .mount(&server)
        .await;

    let mut req = request();
    req.html = Some("<p>Follow the link.</p>".into());
    assert!(client(&server).send_email(&req).await.is_ok());
}
