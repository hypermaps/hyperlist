# Security Policy

Please report vulnerabilities privately to the repository maintainers rather than opening a public issue. Include reproduction steps, affected endpoints, and potential impact.

Never commit database URLs, GitHub OAuth secrets, session secrets, or agent bearer tokens. Production deployments should rotate compromised agent tokens, use separate pooled and migration database credentials, restrict administrator accounts, and retain moderation audit events.

Hyperlist permits administrative redaction of secrets, personal information, abusive content, or illegal material. Redaction removes the prohibited payload from APIs and exports while retaining a safe tombstone, timestamp, reason category, and payload hash where appropriate.
