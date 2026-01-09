# Tunnel Runbook (elifsenaonsoz.site)

Bu döküman, LMS'i public domain üzerinden erişilebilir yapmak için gereken adımları açıklar.

## Domain Planı

| Subdomain | Port | Amaç |
|-----------|------|------|
| lms.elifsenaonsoz.site | 5173 | Frontend (Vite) |
| api.elifsenaonsoz.site | 3000 | Backend (Express) |

---

## Opsiyon A: Cloudflare Tunnel (Önerilen)

### 1. Cloudflare Hesabı ve Domain Ekleme

```bash
# Namecheap'te nameserver'ları değiştir:
# ns1.cloudflare.com
# ns2.cloudflare.com
```

### 2. Cloudflared Kurulumu (macOS)

```bash
brew install cloudflared

# Auth
cloudflared tunnel login
```

### 3. Tunnel Oluşturma

```bash
# Tunnel oluştur
cloudflared tunnel create lms-demo

# Tunnel ID not alın (örn: abc123-def456)
```

### 4. Config Dosyası

`~/.cloudflared/config.yml` oluştur:

```yaml
tunnel: <TUNNEL_ID>
credentials-file: /Users/<username>/.cloudflared/<TUNNEL_ID>.json

ingress:
  - hostname: lms.elifsenaonsoz.site
    service: http://localhost:5173
  - hostname: api.elifsenaonsoz.site
    service: http://localhost:3000
  - service: http_status:404
```

### 5. DNS Kayıtları

```bash
cloudflared tunnel route dns lms-demo lms.elifsenaonsoz.site
cloudflared tunnel route dns lms-demo api.elifsenaonsoz.site
```

### 6. Tunnel Başlatma

```bash
cloudflared tunnel run lms-demo
```

---

## Opsiyon B: ngrok (Hızlı Fallback)

```bash
# Kurulum
brew install ngrok

# Auth (dashboard'dan token al)
ngrok config add-authtoken <TOKEN>

# Başlat
ngrok http 5173 --domain=lms.elifsenaonsoz.site
ngrok http 3000 --domain=api.elifsenaonsoz.site
```

**Not**: ngrok ile custom domain için ücretli plan gerekebilir.

---

## Opsiyon C: VPS Deploy

### 1. VPS Hazırlama (Ubuntu)

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install nginx nodejs npm -y
npm install -g pm2
```

### 2. Backend Deploy

```bash
cd /var/www/lms-backend
npm ci
pm2 start app.js --name lms-backend
```

### 3. Frontend Deploy

```bash
cd /var/www/lms-frontend
npm ci && npm run build
sudo cp -r dist/* /var/www/html/lms/
```

### 4. Nginx Config

`/etc/nginx/sites-available/lms`:

```nginx
server {
    listen 80;
    server_name lms.elifsenaonsoz.site;
    root /var/www/html/lms;
    index index.html;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
}

server {
    listen 80;
    server_name api.elifsenaonsoz.site;
    
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 5. SSL (Let's Encrypt)

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d lms.elifsenaonsoz.site -d api.elifsenaonsoz.site
```

---

## ENV Güncellemeleri

### Frontend (.env)
```
VITE_API_BASE_URL=https://api.elifsenaonsoz.site
```

### Backend (.env)
```
CORS_ORIGIN=https://lms.elifsenaonsoz.site
BASE_URL=https://api.elifsenaonsoz.site
JWT_SECRET=your-secure-secret
```

### Mobile
```
EXPO_PUBLIC_API_BASE_URL=https://api.elifsenaonsoz.site
```

### Desktop
```
DESKTOP_API_BASE_URL=https://api.elifsenaonsoz.site
```

---

## OAuth Redirect URI'leri

Google Cloud Console ve Azure AD'de ekle:

```
https://api.elifsenaonsoz.site/auth/google/callback
https://api.elifsenaonsoz.site/auth/microsoft/callback
```

---

## Doğrulama

```bash
# Health check
curl -s https://api.elifsenaonsoz.site/health

# Frontend erişim
open https://lms.elifsenaonsoz.site
```

---

## Sorun Giderme

| Sorun | Çözüm |
|-------|-------|
| SSL hatası | certbot renew |
| CORS hatası | Backend CORS_ORIGIN kontrol |
| 502 Bad Gateway | pm2 status, restart if needed |
| Tunnel bağlantı yok | cloudflared tunnel run |
