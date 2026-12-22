import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import type { OrderDetail } from '@/services/checkout-api';
import { createOrderInvoiceHtml } from '@/utils/order-invoice';
import { orderPayment } from '@/utils/order-display';

const PDF_MIME_TYPE = 'application/pdf';

/** A rendered PDF waiting to be saved or shared. */
type PreparedInvoice = { uri: string; filename: string };

/** 'downloads': the phone's Downloads folder; 'saved': a folder the shopper picked; 'shared': the iOS share sheet. */
export type InvoiceDelivery = 'downloads' | 'saved' | 'shared' | 'cancelled';

/** modules/eco-downloads. Missing in Expo Go and in builds made before it was added. */
type EcoDownloads = { savePdf(fileUri: string, filename: string): Promise<boolean> };

function assertCanExport() {
  if (Platform.OS === 'web') {
    throw new Error('Open the eco app on iOS or Android to download this PDF.');
  }
  if (!requireOptionalNativeModule('ExpoPrint') ||
      (Platform.OS === 'ios' && !requireOptionalNativeModule('ExpoSharing'))) {
    throw new Error('Update the eco app to download invoices.');
  }
}

/** Tenor Sans, the app's heading face, for the PDF. Without it the PDF uses Helvetica. */
async function headingFontBase64(): Promise<string | null> {
  try {
    const [{ Asset }, FS, { TenorSans_400Regular }] = await Promise.all([
      import('expo-asset'),
      import('expo-file-system/legacy'),
      import('@expo-google-fonts/tenor-sans/400Regular'),
    ]);
    const font = await Asset.fromModule(TenorSans_400Regular).downloadAsync();
    return font.localUri ? await FS.readAsStringAsync(font.localUri, { encoding: FS.EncodingType.Base64 }) : null;
  } catch {
    return null;
  }
}

/**
 * Step 1: render the invoice (or, before payment, the order summary) to a PDF in the
 * cache.
 */
async function prepareOrderInvoice(order: OrderDetail): Promise<PreparedInvoice> {
  assertCanExport();
  const baseName = (order.orderNumber || order.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const prefix = orderPayment(order).hasInvoice ? 'Invoice' : 'Order-summary';
  const [Print, headingFont] = await Promise.all([import('expo-print'), headingFontBase64()]);
  const { uri } = await Print.printToFileAsync({
    html: createOrderInvoiceHtml(order, headingFont),
    width: 595,
    height: 842,
    ...(Platform.OS === 'ios' ? { margins: { top: 40, right: 37, bottom: 40, left: 37 } } : {}),
  });
  return { uri, filename: `Eco-${prefix}-${baseName}` };
}

/**
 * Step 2: hand the PDF to the shopper. Android saves it to Downloads, like any other
 * download (Android 9 and older ask for a folder); iOS opens the share sheet (Save to Files,
 * Mail, …), the system's way to save a file. The cached file is always removed.
 */
async function deliverOrderInvoice({ uri, filename }: PreparedInvoice): Promise<InvoiceDelivery> {
  const FS = await import('expo-file-system/legacy');

  if (Platform.OS === 'android') {
    const storage = FS.StorageAccessFramework;
    let destination: string | undefined;
    try {
      const downloads = requireOptionalNativeModule<EcoDownloads>('EcoDownloads');
      if (downloads && (await downloads.savePdf(uri, `${filename}.pdf`))) return 'downloads';
      const folder = await storage.requestDirectoryPermissionsAsync();
      if (!folder.granted) return 'cancelled';
      const contents = await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
      destination = await storage.createFileAsync(folder.directoryUri, filename, PDF_MIME_TYPE);
      await storage.writeAsStringAsync(destination, contents, { encoding: FS.EncodingType.Base64 });
      return 'saved';
    } catch (error) {
      if (destination) await storage.deleteAsync(destination, { idempotent: true }).catch(() => {});
      throw error;
    } finally {
      await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  }

  const Sharing = await import('expo-sharing');
  const directory = `${uri.slice(0, uri.lastIndexOf('.'))}-export/`;
  try {
    if (!(await Sharing.isAvailableAsync()) || !FS.cacheDirectory) {
      throw new Error('Saving PDFs is unavailable on this device.');
    }
    await FS.makeDirectoryAsync(directory);
    const target = `${directory}${filename}.pdf`;
    await FS.moveAsync({ from: uri, to: target });
    await Sharing.shareAsync(target, { mimeType: PDF_MIME_TYPE, UTI: 'com.adobe.pdf' });
    return 'shared';
  } finally {
    await Promise.all([
      FS.deleteAsync(directory, { idempotent: true }).catch(() => {}),
      FS.deleteAsync(uri, { idempotent: true }).catch(() => {}),
    ]);
  }
}

/** Render and deliver in one go. */
export async function downloadOrderInvoice(order: OrderDetail): Promise<InvoiceDelivery> {
  return deliverOrderInvoice(await prepareOrderInvoice(order));
}
