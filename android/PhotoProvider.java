package cn.shiguang.kitchen;

import android.content.ContentProvider;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

// WebView needs a readable content URI. Only expose our own short-lived JPEGs to this app.
public final class PhotoProvider extends ContentProvider {
    private static File folder(Context context) {
        return new File(context.getCacheDir(), "album");
    }

    static void clear(Context context) {
        File[] files = folder(context).listFiles();
        if (files != null) for (File f : files) f.delete();
    }

    @Override public boolean onCreate() {
        clear(getContext());
        return true;
    }

    static Uri prepare(Context context, Uri source) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        String type = resolver.getType(source);
        if ("image/jpeg".equals(type) || "image/png".equals(type) || "image/webp".equals(type)
                || "image/gif".equals(type) || android.os.Build.VERSION.SDK_INT < 28) return source;
        Bitmap photo = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, source),
                (decoder, info, src) -> {
                    int width = info.getSize().getWidth(), height = info.getSize().getHeight();
                    double scale = Math.min(1, 1440.0 / Math.max(width, height));
                    decoder.setTargetSize(Math.max(1, (int)Math.round(width * scale)),
                            Math.max(1, (int)Math.round(height * scale)));
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                });
        try {
            File dir = folder(context);
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
            File jpg = File.createTempFile("image", ".jpg", dir);
            try (FileOutputStream out = new FileOutputStream(jpg)) {
                if (!photo.compress(Bitmap.CompressFormat.JPEG, 94, out)) throw new IOException();
            } catch (IOException e) {
                jpg.delete();
                throw e;
            }
            return Uri.parse("content://" + context.getPackageName() + ".album/" + jpg.getName());
        } finally {
            photo.recycle();
        }
    }

    private File file(Uri uri) {
        String name = uri.getLastPathSegment();
        return name != null && name.matches("image-?[0-9]+[.]jpg") ? new File(folder(getContext()), name) : null;
    }

    @Override public String getType(Uri uri) { return "image/jpeg"; }

    @Override public Cursor query(Uri uri, String[] columns, String selection, String[] args, String sort) {
        File jpg = file(uri);
        if (columns == null) columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        if (jpg != null && jpg.isFile()) {
            MatrixCursor.RowBuilder row = cursor.newRow();
            for (String key : columns) {
                if (OpenableColumns.DISPLAY_NAME.equals(key)) row.add("photo.jpg");
                else if (OpenableColumns.SIZE.equals(key)) row.add(jpg.length());
                else row.add(null);
            }
        }
        return cursor;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File jpg = file(uri);
        if (jpg == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(jpg, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public int delete(Uri uri, String where, String[] args) { throw new UnsupportedOperationException(); }
    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) { throw new UnsupportedOperationException(); }
}
