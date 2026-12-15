import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { CameraView, useCameraPermissions } from "expo-camera";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { displayHost, firstReachable, normalizeServerUrl, parsePairing, type ScanResult } from "./src/pairing";

const AnyWebView = WebView as unknown as React.ComponentType<any>;

const STORAGE_KEY = "opencode-pad-expo.serverURL.v1";
const DEFAULT_URL = "http://192.168.1.2:4096";

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [base, setBase] = useState("");
  const [loadUri, setLoadUri] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [urlText, setUrlText] = useState(DEFAULT_URL);
  const [webError, setWebError] = useState<string | null>(null);
  const webRef = useRef<any>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (value) {
          setBase(value);
          setLoadUri(value);
        }
      })
      .finally(() => setReady(true));
  }, []);

  const openWeb = useCallback(async (result: Pick<ScanResult, "base" | "loadUrl">) => {
    setBase(result.base);
    setLoadUri(result.loadUrl);
    setWebError(null);
    await AsyncStorage.setItem(STORAGE_KEY, result.base).catch(() => {});
  }, []);

  const connect = useCallback(
    async (raw: string) => {
      const normalized = normalizeServerUrl(raw);
      if (!normalized) return;
      const results = parsePairing(normalized);
      if (!results) {
        Alert.alert("接続できません", "サーバー URL またはペアリングリンクを入力してください。");
        return;
      }
      const chosen = (await firstReachable(results)) ?? results[0];
      await openWeb(chosen);
      setSettingsOpen(false);
    },
    [openWeb],
  );

  const handleScan = useCallback(
    async (raw: string): Promise<boolean> => {
      const results = parsePairing(raw);
      if (!results) return false;
      const chosen = (await firstReachable(results)) ?? results[0];
      await openWeb(chosen);
      setScannerOpen(false);
      return true;
    },
    [openWeb],
  );

  if (!ready) {
    return (
      <View style={styles.boot}>
        <StatusBar style="light" />
        <ActivityIndicator color="#ffffff" />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      {loadUri ? (
        <View style={styles.flex}>
          <View style={styles.header}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {displayHost(base) || "opencode"}
            </Text>
            <HeaderButton label="QR" onPress={() => setScannerOpen(true)} />
            <HeaderButton label="⟳" onPress={() => webRef.current?.reload()} />
            <HeaderButton
              label="⚙︎"
              onPress={() => {
                setUrlText(base || DEFAULT_URL);
                setSettingsOpen(true);
              }}
            />
          </View>
          {webError ? (
            <Pressable
              style={styles.errorBar}
              onPress={() => {
                setWebError(null);
                webRef.current?.reload();
              }}
            >
              <Text style={styles.errorText} numberOfLines={2}>
                {webError}（タップで再読込）
              </Text>
            </Pressable>
          ) : null}
          <AnyWebView
            ref={webRef}
            source={{ uri: loadUri }}
            style={styles.webview}
            originWhitelist={["*"]}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            onError={(event: { nativeEvent: { description?: string } }) => setWebError(event.nativeEvent.description || "読み込みに失敗しました")}
            onShouldStartLoadWithRequest={(request: { url: string }) => {
              const url = request.url;
              if (/^(https?|about|blob|data):/i.test(url)) return true;
              Linking.openURL(url).catch(() => {});
              return false;
            }}
          />
        </View>
      ) : (
        <SetupScreen initialUrl={DEFAULT_URL} onConnect={connect} onScan={() => setScannerOpen(true)} />
      )}

      <Modal
        visible={settingsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Text style={styles.modalTitle}>サーバー設定</Text>
          <Text style={styles.help}>
            opencode サーバーの URL、またはペアリングリンク（…/auth/connect/…）を入力してください。
          </Text>
          <TextInput
            style={styles.input}
            value={urlText}
            onChangeText={setUrlText}
            placeholder={DEFAULT_URL}
            placeholderTextColor="#777777"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={() => {
              void connect(urlText);
            }}
          />
          <Pressable
            style={styles.primaryButton}
            onPress={() => {
              void connect(urlText);
            }}
          >
            <Text style={styles.primaryButtonText}>接続</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryButton}
            onPress={() => {
              setSettingsOpen(false);
              setScannerOpen(true);
            }}
          >
            <Text style={styles.secondaryButtonText}>QR コードをスキャン</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => setSettingsOpen(false)}>
            <Text style={styles.secondaryButtonText}>閉じる</Text>
          </Pressable>
        </View>
      </Modal>

      <Modal
        visible={scannerOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScannerOpen(false)}
      >
        <ScannerModal onScan={handleScan} onClose={() => setScannerOpen(false)} />
      </Modal>
    </View>
  );
}

function HeaderButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.headerButton} onPress={onPress} hitSlop={8}>
      <Text style={styles.headerButtonText}>{label}</Text>
    </Pressable>
  );
}

function SetupScreen({
  initialUrl,
  onConnect,
  onScan,
}: {
  initialUrl: string;
  onConnect: (raw: string) => Promise<void>;
  onScan: () => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConnect(url);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.setup}>
      <Text style={styles.title}>opencode pad</Text>
      <Text style={styles.help}>
        Mac で動く opencode サーバーの URL を入力してください。ペアリング QR コードを読み取るか、ペアリングリンクを貼り付けても接続できます。
      </Text>
      <TextInput
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        placeholder={DEFAULT_URL}
        placeholderTextColor="#777777"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={() => {
          void submit();
        }}
      />
      <Pressable style={styles.primaryButton} onPress={() => void submit()} disabled={busy}>
        <Text style={styles.primaryButtonText}>{busy ? "確認中…" : "接続"}</Text>
      </Pressable>
      <Pressable style={styles.secondaryButton} onPress={onScan}>
        <Text style={styles.secondaryButtonText}>QR コードをスキャン</Text>
      </Pressable>
      <Text style={styles.note}>ペアリングリンクは 1 回限り・5 分有効です。</Text>
    </View>
  );
}

function ScannerModal({
  onScan,
  onClose,
}: {
  onScan: (raw: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [message, setMessage] = useState("opencode のペアリング QR コードを枠内に写してください");
  const handledRef = useRef(false);
  const lastRef = useRef<{ value: string; at: number } | null>(null);

  useEffect(() => {
    if (!permission) return;
    if (!permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
  }, [permission, requestPermission]);

  const handleBarcode = useCallback(
    ({ data }: { data: string }) => {
      if (handledRef.current) return;
      const now = Date.now();
      if (lastRef.current && lastRef.current.value === data && now - lastRef.current.at < 2000) return;
      lastRef.current = { value: data, at: now };
      handledRef.current = true;
      onScan(data)
        .then((accepted) => {
          if (accepted) {
            onClose();
          } else {
            handledRef.current = false;
            setMessage("opencode のペアリング QR ではありません。もう一度スキャンしてください");
          }
        })
        .catch(() => {
          handledRef.current = false;
          setMessage("読み取りに失敗しました。もう一度スキャンしてください");
        });
    },
    [onScan, onClose],
  );

  if (!permission) {
    return (
      <View style={styles.scannerFallback}>
        <Text style={styles.help}>カメラを準備中…</Text>
        <Pressable style={styles.secondaryButton} onPress={onClose}>
          <Text style={styles.secondaryButtonText}>閉じる</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.scannerFallback}>
        <Text style={styles.help}>カメラの権限が必要です。</Text>
        {permission.canAskAgain ? (
          <Pressable
            style={styles.primaryButton}
            onPress={() => {
              requestPermission().catch(() => {});
            }}
          >
            <Text style={styles.primaryButtonText}>カメラを許可</Text>
          </Pressable>
        ) : (
          <Text style={styles.note}>設定アプリ &gt; opencode pad からカメラを許可してください。</Text>
        )}
        <Pressable style={styles.secondaryButton} onPress={onClose}>
          <Text style={styles.secondaryButtonText}>閉じる</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.scannerRoot}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={handleBarcode}
      />
      <View style={[styles.scannerOverlay, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
        <View style={styles.scannerTopRow} pointerEvents="box-none">
          <View style={styles.flex} />
          <Pressable style={styles.scannerClose} onPress={onClose}>
            <Text style={styles.scannerCloseText}>閉じる</Text>
          </Pressable>
        </View>
        <View style={styles.flex} pointerEvents="none" />
        <Text style={styles.scannerMessage}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0e0e0e" },
  flex: { flex: 1 },
  boot: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0e0e0e" },
  header: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    backgroundColor: "#161616",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2a2a2a",
  },
  headerTitle: { flex: 1, color: "#ffffff", fontSize: 15, fontWeight: "600" },
  headerButton: { paddingHorizontal: 10, paddingVertical: 6 },
  headerButtonText: { color: "#9cc8ff", fontSize: 17, fontWeight: "600" },
  errorBar: { backgroundColor: "#5b1515", paddingHorizontal: 12, paddingVertical: 8 },
  errorText: { color: "#ffd6d6", fontSize: 12 },
  webview: { flex: 1, backgroundColor: "#ffffff" },
  setup: { flex: 1, paddingHorizontal: 22, paddingTop: 40, backgroundColor: "#0e0e0e" },
  title: { color: "#ffffff", fontSize: 28, fontWeight: "700", marginBottom: 12 },
  help: { color: "#b8b8b8", fontSize: 14, lineHeight: 20, marginBottom: 16 },
  note: { color: "#8a8a8a", fontSize: 12, marginTop: 14 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#343434",
    backgroundColor: "#1a1a1a",
    color: "#ffffff",
    paddingHorizontal: 12,
    fontSize: 15,
    marginBottom: 14,
  },
  primaryButton: {
    height: 46,
    borderRadius: 10,
    backgroundColor: "#3b82f6",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  primaryButtonText: { color: "#ffffff", fontSize: 16, fontWeight: "600" },
  secondaryButton: {
    height: 46,
    borderRadius: 10,
    backgroundColor: "#222222",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  secondaryButtonText: { color: "#cfcfcf", fontSize: 15, fontWeight: "500" },
  modalRoot: { flex: 1, backgroundColor: "#0e0e0e", paddingHorizontal: 22, paddingTop: 28 },
  modalTitle: { color: "#ffffff", fontSize: 22, fontWeight: "700", marginBottom: 10 },
  scannerRoot: { flex: 1, backgroundColor: "#000000" },
  scannerOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  scannerTopRow: { flexDirection: "row", alignItems: "center" },
  scannerClose: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  scannerCloseText: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  scannerMessage: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "500",
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    overflow: "hidden",
  },
  scannerFallback: {
    flex: 1,
    backgroundColor: "#0e0e0e",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
});
