# opencode-pad

[opencode](https://opencode.ai) の Web UI を WKWebView で表示する Expo アプリ（iOS / Android、iOS 16.4+）。

`opencode serve` の Web UI は HTTP だとカメラが使えないため、ネイティブの QR スキャナで `opencode pair` のペアリング QR を読み取れるようにしたもの。iPad / iPhone のホーム画面アプリとして使える。

## 機能
- サーバー URL / ペアリングリンク（`…/auth/connect/<code>`）で接続
- ネイティブ QR スキャナ（`expo-camera`）で `opencode pair` の QR（`{"code","urls"}`）を読み取り
  - URL が複数あるときは `/api/info` に応答する到達可能な URL を自動選択
- 接続後は WebView で Web UI を表示（Cookie / localStorage は WebView に永続化）
- ヘッダー: `QR` スキャン / `⟳` リロード / `⚙︎` サーバー設定
- iOS は ATS で HTTP 許可（`NSAllowsArbitraryLoads`）、カメラ権限あり

## 対応環境
- Expo SDK 58 / React Native 0.88
- 主な依存: `react-native-webview`, `expo-camera`, `@react-native-async-storage/async-storage`, `react-native-safe-area-context`
- opencode v2.5.1 の Web UI（HTTP）で動作確認

## 使い方
1. Mac などで opencode を起動し、ペアリングリンク / QR を発行する
   ```sh
   opencode serve --hostname 0.0.0.0 --port 4096
   opencode pair                 # LAN / ZeroTier 向け
   opencode pair --remote --yes  # OpenTunnel のリモートリンク向け（HTTPS）
   ```
2. アプリを起動し、右上の `QR` から表示された QR を読み取る
   - または表示されたリンク（`https://…/auth/connect/<code>`）を URL 欄に貼り付けて「接続」
   - ペアリングリンクは 1 回限り・5 分有効
3. 一度接続するとサーバー URL が保存され、次回からはアプリを開くだけでホーム画面に入る

## インストール（iOS）
- [Releases](../../releases) の未署名 IPA（`opencode-pad-expo-unsigned.ipa`）を使う
- Sideloadly / AltStore / SideStore などで自分の Apple ID で再署名してインストール
  - 無料 Apple ID の場合、署名は 7 日で期限切れ

## ビルド
```sh
npm install
npx expo start                 # Expo Go / 開発
npx expo prebuild -p ios       # ios/ を生成（CNG）
xcodebuild -workspace ios/opencodepad.xcworkspace -scheme opencodepad \
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' \
  -derivedDataPath ios/build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
APP=ios/build/Build/Products/Release-iphoneos/opencodepad.app
rm -rf build/ipa opencode-pad-expo-unsigned.ipa && mkdir -p build/ipa/Payload
cp -R "$APP" build/ipa/Payload/
(cd build/ipa && zip -qry ../../opencode-pad-expo-unsigned.ipa Payload)
```

または EAS Build:
```sh
npx eas-cli@latest build -p ios --profile preview
```

## EAS
- プロジェクト: `@rniro/opencode-pad` — https://expo.dev/accounts/rniro/projects/opencode-pad
- `eas.json`: `development` / `preview` / `production`

## ライセンス
MIT
