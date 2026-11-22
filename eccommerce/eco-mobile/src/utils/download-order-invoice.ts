import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import type { OrderDetail } from '@/services/checkout-api';
import { createOrderInvoiceHtml } from '@/utils/order-invoice';
import { orderPayment } from '@/utils/order-display';

const PDF_MIME_TYPE = 'application/pdf';

export async function downloadOrderInvoice(order: OrderDetail) {
  if (Platform.OS === 'web') {
    throw new Error('Open the eco app on iOS or Android to download this PDF.');
  }

  if (!requireOptionalNativeModule('ExpoPrint') ||
      (Platform.OS === 'ios' && !requireOptionalNativeModule('ExpoSharing'))) {
    throw new Error('Update the eco app to download invoices.');
  }

  const baseName = (order.orderNumber || order.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const prefix = orderPayment(order).hasInvoice ? 'Invoice' : 'Order-summary';
  const filename = `Eco-${prefix}-${baseName}`;
  const Print = await import('expo-print');
  const FS = await import('expo-file-system/legacy');

  if (Platform.OS === 'android') {
    const storage = FS.StorageAccessFramework;
    const folder = await storage.requestDirectoryPermissionsAsync();
    if (!folder.granted) return 'cancelled';

    const { uri } = await Print.printToFileAsync({
      html: createOrderInvoiceHtml(order),
      width: 595,
      height: 842,
    });

    let destination: string | undefined;
    try {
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
  if (!(await Sharing.isAvailableAsync()) || !FS.cacheDirectory) {
    throw new Error('Saving PDFs is unavailable on this device.');
  }

  const { uri } = await Print.printToFileAsync({
    html: createOrderInvoiceHtml(order),
    width: 595,
    height: 842,
    margins: { top: 40, right: 37, bottom: 40, left: 37 },
  });
  const directory = `${uri.slice(0, uri.lastIndexOf('.'))}-export/`;
  try {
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
