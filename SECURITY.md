# Security Policy

## MADDE 14 Compliance

This document outlines security controls implemented to meet contract MADDE 14 requirements.

### Security Controls Mapping

| Requirement | Implementation | Status |
|-------------|----------------|--------|
| **SSL/TLS (HTTPS)** | Reverse proxy (nginx/Cloudflare) | Production only |
| **Password Hashing** | bcrypt (10 salt rounds) | ✅ Implemented |
| **SQL Injection** | Prisma ORM (parameterized queries) | ✅ Implemented |
| **XSS Protection** | sanitize-html + CSP headers | ✅ Implemented |
| **CSRF Protection** | SameSite cookies + JWT headers | ✅ Implemented |
| **Rate Limiting** | express-rate-limit | ✅ Implemented |
| **Audit Logging** | AuditLog database table | ✅ Implemented |
| **KVKK Compliance** | Data minimization + export/delete | ✅ Documented |

---

## Security Features

### 1. Authentication & Authorization

**Password Storage**:
- All passwords hashed with bcrypt (cost factor: 10)
- Never stored in plaintext
- Password comparison via secure hash verification

**JWT Tokens**:
- HS256 algorithm
- 7-day expiration (configurable)
- Signed with `JWT_SECRET` environment variable

### 2. HTTP Security Headers

Configured via [helmet](https://helmetjs.github.io/):

```javascript
helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true },
})
```

Headers applied:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: no-referrer`
- `Strict-Transport-Security` (production only)

### 3. Rate Limiting

**Auth Endpoints** (`/auth/*`):
- 20 requests per 10 minutes per IP
- Prevents brute-force login attempts

**API General**:
- 600 requests per 10 minutes per IP

**Exam Submission**:
- 10 requests per minute (prevents rapid submission abuse)

### 4. Audit Logging

All security-relevant events logged to `AuditLog` database table:

**Events tracked**:
- `LOGIN_SUCCESS` / `LOGIN_FAILED`
- `EXAM_STARTED` / `EXAM_SUBMITTED`
- `ROLE_CHANGED`
- `PASSWORD_RESET`
- `USER_CREATED` / `USER_DELETED`

**Log format**:
```json
{
  "eventType": "LOGIN_SUCCESS",
  "userId": 123,
  "targetId": null,
  "targetType": null,
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0...",
  "details": "{}",
  "timestamp": "2024-01-08T10:00:00Z"
}
```

**Security**: Passwords and tokens are **never** logged (masked).

### 5. Input Validation & Sanitization

**SQL Injection Prevention**:
- Prisma ORM enforces parameterized queries
- No raw SQL string concatenation

**XSS Prevention**:
- Server-side HTML sanitization (`sanitize-html`)
- Content Security Policy (CSP)
- No user input rendered without escaping

### 6. Data Protection (KVKK)

**Data Minimization**:
- Only collect necessary PII: name, email, role
- No sensitive data in logs (masked)

**User Rights**:
- Data export: Admin panel provides user data export
- Data deletion: Soft delete (mark inactive) vs hard delete
- Data retention: Configurable per deployment

**Encryption**:
- Passwords: bcrypt hashed
- Database: Encryption at rest (deployment-specific)
- Transit: HTTPS enforced in production

---

## Environment Variables

Required security configuration (`.env` file):

```env
# JWT Authentication
JWT_SECRET=<generate-strong-random-string>
JWT_EXPIRES_IN=7d

# Database (use strong password)
DATABASE_URL=postgresql://user:password@localhost:5432/lmsdb

# Production Security
ENFORCE_HTTPS=false  # Set to true in production
NODE_ENV=production  # Enables production security mode

# OAuth (if using)
GOOGLE_CLIENT_SECRET=<from-google-console>
MICROSOFT_CLIENT_SECRET=<from-azure-portal>
```

**Generate strong JWT_SECRET**:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## Security Automation

Run automated security checks:

```bash
# All checks
npm run security:all

# Individual checks
npm run security:deps      # Dependency vulnerabilities
npm run security:headers   # HTTP security headers
npm run security:secrets   # Secret scanning (requires gitleaks)
npm run security:sast      # Static analysis (requires semgrep)
```

### Installing Security Tools

**gitleaks** (secret scanner):
```bash
brew install gitleaks
# or
go install github.com/gitleaks/gitleaks/v8@latest
```

**semgrep** (SAST):
```bash
brew install semgrep
# or
pip install semgrep
```

---

## Deployment Security Checklist

Before deploying to production:

- [ ] Set `NODE_ENV=production`
- [ ] Enable HTTPS via reverse proxy (nginx/Cloudflare)
- [ ] Set strong `JWT_SECRET` (64+ random bytes)
- [ ] Configure firewall (only 80/443 exposed)
- [ ] Enable database encryption at rest
- [ ] Set up automated backups
- [ ] Configure log rotation
- [ ] Run `npm audit` and fix vulnerabilities
- [ ] Review and update security headers
- [ ] Enable `ENFORCE_HTTPS=true` if using HTTPS enforcement middleware

### Reverse Proxy Example (nginx)

```nginx
server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## Incident Response

If you discover a security vulnerability:

1. **Do not** create a public GitHub issue
2. Contact: [security contact email]
3. Include:
   - Description of vulnerability
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

---

## Security Testing

### Rate Limit Test
```bash
# Test login rate limiting
for i in {1..25}; do
  curl -X POST http://localhost:3000/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com","password":"wrong"}' &
done
# Expected: First 20 succeed, next 5 return 429
```

### SQL Injection Test
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@test.com OR 1=1--","password":"anything"}'
# Expected: 401 Invalid credentials (not SQL error)
```

### Audit Log Verification
```sql
-- Check recent login events
SELECT * FROM "AuditLog" 
WHERE "eventType" = 'LOGIN_SUCCESS' 
ORDER BY timestamp DESC 
LIMIT 10;
```

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2024-01-08 | Initial security documentation |

---

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [helmet.js](https://helmetjs.github.io/)
- [Prisma Security](https://www.prisma.io/docs/guides/performance-and-optimization/prisma-client-transactions-guide)
- [bcrypt](https://github.com/kelektiv/node.bcrypt.js)
