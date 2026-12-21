import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";

/** A progress photo from the camera or the library as a JPEG data URL, at most 900 px on its
 *  long side and under about 850 kB, as the web app stores it; null when nothing was taken. */
export async function pickPhoto(camera: boolean) {
  if (camera && !(await requestCameraPermissionsAsync()).granted) return null;
  const result = await (camera ? launchCameraAsync : launchImageLibraryAsync)({
    mediaTypes: ["images"],
    quality: 1,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  const image = await (
    Math.max(asset.width, asset.height) > 900
      ? context.resize(asset.width >= asset.height ? { width: 900 } : { height: 900 })
      : context
  ).renderAsync();
  const save = (compress: number) =>
    image.saveAsync({ base64: true, compress, format: SaveFormat.JPEG });
  let out = await save(0.72);
  if ((out.base64?.length ?? 0) > 850000) out = await save(0.5);
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}
