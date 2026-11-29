import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import type { OrderDetail } from '@/services/checkout-api';
import { createOrderInvoiceHtml } from '@/utils/order-invoice';
import { orderPayment } from '@/utils/order-display';

const PDF_MIME_TYPE = 'application/pdf';

/** A rendered PDF waiting to be saved or shared. */
export type PreparedInvoice = { uri: string; filename: string };

export type InvoiceDelivery = 'saved' | 'shared' | 'cancelled';

function assertCanExport() {
  if (Platform.OS === 'web') {
    throw new Error('Open the eco app on iOS or Android to download this PDF.');
  }
  if (!requireOptionalNativeModule('ExpoPrint') ||
      (Platform.OS === 'ios' && !requireOptionalNativeModule('ExpoSharing'))) {
    throw new Error('Update the eco app to download invoices.');
  }
}

/**
 * Step 1: render the invoice (or, before payment, the order summary) to a PDF in the
 * cache. Nothing is shown to the shopper yet, so this can run behind an animation.
 */
export async function prepareOrderInvoice(order: OrderDetail): Promise<PreparedInvoice> {
  assertCanExport();
  const baseName = (order.orderNumber || order.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const prefix = orderPayment(order).hasInvoice ? 'Invoice' : 'Order-summary';
  const Print = await import('expo-print');
  const { uri } = await Print.printToFileAsync({
    html: createOrderInvoiceHtml(order),
    width: 595,
    height: 842,
    ...(Platform.OS === 'ios' ? { margins: { top: 40, right: 37, bottom: 40, left: 37 } } : {}),
  });
  return { uri, filename: `Eco-${prefix}-${baseName}` };
}

/**
 * Step 2: hand the PDF to the shopper — Android asks for a folder and saves it there;
 * iOS opens the share sheet (Save to Files, Mail, …). The cached file is always removed.
 */
export async function deliverOrderInvoice({ uri, filename }: PreparedInvoice): Promise<InvoiceDelivery> {
  const FS = await import('expo-file-system/legacy');

  if (Platform.OS === 'android') {
    const storage = FS.StorageAccessFramework;
    let destination: string | undefined;
    try {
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

/** Removes a prepared PDF that was never delivered (the flow failed part-way). */
export async function discardPreparedInvoice({ uri }: PreparedInvoice) {
  const FS = await import('expo-file-system/legacy');
  await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/** Render and deliver in one go. */
export async function downloadOrderInvoice(order: OrderDetail): Promise<InvoiceDelivery> {
  return deliverOrderInvoice(await prepareOrderInvoice(order));
}
