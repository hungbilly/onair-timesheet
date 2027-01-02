import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Image, Linking, View } from "react-native";
import type { Picked } from "@/lib/uploadReceipt";
import { Button, color, Icon, Notice, s, Small, T, TextButton } from "./ui";

// Photo with the camera, photo from the phone, or a PDF.
export const ReceiptField = ({ label, file, saved, onChange }: { label: string; file: Picked | null; saved?: boolean; onChange: (file: Picked | null) => void }) => {
  const [note, setNote] = useState<"" | "camera" | "failed">("");
  const photo = (result: ImagePicker.ImagePickerResult) => {
    const asset = result.canceled ? null : result.assets[0];
    if (asset) onChange({ uri: asset.uri, name: asset.fileName || "photo.jpg", type: asset.mimeType || "image/jpeg", size: asset.fileSize });
  };
  const run = (work: () => Promise<void>) => async () => {
    setNote("");
    try { await work(); } catch (error) { console.warn("Error choosing a receipt:", error); setNote("failed"); }
  };
  const camera = run(async () => {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return setNote("camera");
    photo(await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 }));
  });
  const library = run(async () => photo(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 })));
  const pdf = run(async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) onChange({ uri: asset.uri, name: asset.name, type: asset.mimeType || (/\.pdf$/i.test(asset.name) ? "application/pdf" : "image/jpeg"), size: asset.size });
  });

  return (
    <View style={{ gap: 8 }}>
      <Small>{label}</Small>
      {file ? (
        <View style={[s.between, { justifyContent: "flex-start", backgroundColor: color.pale, borderRadius: 10, padding: 10 }]}>
          {file.type.startsWith("image/") ? <Image source={{ uri: file.uri }} accessibilityLabel="Receipt" style={{ width: 72, height: 72, borderRadius: 8 }} /> : <Icon name="document-text-outline" size={32} />}
          <T size={14} numberOfLines={2} style={{ flex: 1 }}>{file.name}</T>
          <TextButton label="Change" onPress={() => onChange(null)} />
        </View>
      ) : (
        <>
          {saved && <T size={15}>已有 receipt，揀新嘅就會換過張。</T>}
          <Button icon="camera-outline" label={`影 ${label.toLowerCase()}`} kind="outline" onPress={camera} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button icon="image-outline" label="揀相" kind="outline" style={{ flex: 1 }} onPress={library} />
            <Button icon="document-outline" label="揀檔案 / PDF" kind="outline" style={{ flex: 1 }} onPress={pdf} />
          </View>
        </>
      )}
      {note === "failed" && <Notice>開唔到，請再試或者揀另一張。</Notice>}
      {note === "camera" && (
        <View><Notice>未開相機權限，所以影唔到。</Notice><TextButton label="去設定開啟" onPress={() => Linking.openSettings()} /></View>
      )}
    </View>
  );
};
