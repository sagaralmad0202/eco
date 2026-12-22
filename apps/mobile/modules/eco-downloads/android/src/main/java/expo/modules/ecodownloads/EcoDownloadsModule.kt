package expo.modules.ecodownloads

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException

/**
 * Saves a PDF to the phone's Downloads folder, as a browser download would.
 * Android 10 and later need no permission for this. On older versions `savePdf` returns
 * false and the app asks for a folder instead.
 */
class EcoDownloadsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("EcoDownloads")

    AsyncFunction("savePdf") { fileUri: String, filename: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        false
      } else {
        saveToDownloads(fileUri, filename)
        true
      }
    }
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun saveToDownloads(fileUri: String, filename: String) {
    val path = Uri.parse(fileUri).path ?: throw IOException("The PDF could not be found.")
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
      put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
      put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
      // Hidden from other apps until it is completely written.
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
      ?: throw IOException("The PDF could not be saved to Downloads.")
    try {
      val output = resolver.openOutputStream(target)
        ?: throw IOException("The PDF could not be saved to Downloads.")
      output.use { out -> File(path).inputStream().use { input -> input.copyTo(out) } }
      val done = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
      resolver.update(target, done, null, null)
    } catch (error: Exception) {
      resolver.delete(target, null, null)
      throw error
    }
  }
}
