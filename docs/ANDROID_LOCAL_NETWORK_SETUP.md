# Android Backend Network & API URL Setup

This guide explains how **Tree of Life** connects to the Express backend (`server/src/server.ts`, default port `3001`) across emulators, physical phones, and release builds.

---

## 1. Run the Backend Locally

```bash
npm install
npm run dev          # Starts Express API (:3001), Vite PWA (:3000), and 15m scraper
# OR backend only:
npm run dev:server
```

The Express server binds to **`0.0.0.0:3001`**, so it accepts connections from:
- Your laptop (`http://localhost:3001/api/health`)
- An Android emulator (`http://10.0.2.2:3001/api/health`)
- A physical phone on the same Wi-Fi network (`http://<YOUR_PC_LAN_IP>:3001/api/health`)
- A physical phone using `adb reverse` (`http://127.0.0.1:3001/api/health`)

---

## 2. How URL Selection Works (No Silent Rewriting)

- **Debug builds (`app/src/debug/res/xml/network_security_config.xml`)** allow cleartext HTTP strictly for local development.
- **Release builds (`app/src/main/res/xml/network_security_config.xml`)** strictly enforce **HTTPS only** (`cleartextTrafficPermitted="false"`).
- **`RetrofitClient.resolveEndpointUrl(...)`** validates the configured URL at startup and **never** silently rewrites `10.0.2.2` to `127.0.0.1`.

| Target | Configuration |
| :--- | :--- |
| **Android Emulator (default)** | Uses `http://10.0.2.2:3001/` automatically (no extra flags needed). |
| **Physical Phone — Option A: `adb reverse`** | Forward port `3001` and pass `-PDEBUG_API_BASE_URL=http://127.0.0.1:3001/` when building debug. |
| **Physical Phone — Option B: Same Wi-Fi LAN IP** | Pass `-PDEBUG_API_BASE_URL=http://<YOUR_PC_LAN_IP>:3001/` when building debug. |
| **Release Build (Production)** | Pass `-PRELEASE_API_BASE_URL=https://<your-deployed-api>/` (or env var `RELEASE_API_BASE_URL`). HTTPS required. |

---

## 3. Physical Phone Setup

### Option A: `adb reverse` (USB or Wireless Debugging)

If more than one device/emulator is connected, always pass **`-s <serial>`**:

```powershell
$adb = "C:\Users\Nagarjuna\AppData\Local\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb -s <YOUR_PHONE_SERIAL> reverse tcp:3001 tcp:3001
& $adb -s <YOUR_PHONE_SERIAL> reverse --list
```

Then build/install the debug APK pointing explicitly to the forwarded loopback:

```powershell
.\gradlew.bat :app:assembleDebug -PDEBUG_API_BASE_URL=http://127.0.0.1:3001/
& $adb -s <YOUR_PHONE_SERIAL> install -r "app\build\outputs\apk\debug\app-debug.apk"
```

### Option B: PC LAN IP Over Wi-Fi (No Cable / No `adb reverse`)

1. Find your PC's Wi-Fi IPv4 address:
   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' } | Select-Object InterfaceAlias, IPAddress
   ```
2. Allow **TCP port `3001`** inbound in Windows Defender Firewall (Private network only):
   ```powershell
   New-NetFirewallRule -DisplayName "Tree of Life API 3001" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow -Profile Private
   ```
3. Verify your phone's browser can open `http://<YOUR_PC_LAN_IP>:3001/api/health` on the same Wi-Fi network (AP isolation / guest Wi-Fi must be off).
4. Build and install with your LAN IP:
   ```powershell
   .\gradlew.bat :app:assembleDebug -PDEBUG_API_BASE_URL=http://<YOUR_PC_LAN_IP>:3001/
   ```

---

## 4. Release Builds (Deployed HTTPS Backend)

`https://api.treeoflife-e1838.web.app/` is currently a placeholder endpoint and does not serve a valid API TLS certificate. Before distributing a standalone release APK that needs live backend APIs (`/api/alerts`, `/api/diagnose`, `/api/mandi/*`), deploy `server/src/server.ts` to an HTTPS host and pass `RELEASE_API_BASE_URL=https://<your-api-domain>/` (via Gradle property or GitHub Actions variable).

*(Note: in-app **app update checks** fall back directly to GitHub's public HTTPS API, so update checks work 24/7 even without a deployed backend server.)*
