package cn.shiguang.kitchen;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.BufferedReader;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.ByteBuffer;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.LinkedHashSet;
import org.tensorflow.lite.Interpreter;

final class FoodClassifier {
    private final AssetManager assets;

    FoodClassifier(AssetManager assets) { this.assets = assets; }

    private Interpreter open(String name) throws IOException {
        try (AssetFileDescriptor fd = assets.openFd(name);
             FileInputStream stream = fd.createInputStream()) {
            MappedByteBuffer model = stream.getChannel().map(FileChannel.MapMode.READ_ONLY,
                    fd.getStartOffset(), fd.getLength());
            return new Interpreter(model, new Interpreter.Options().setNumThreads(2));
        }
    }

    // Both pinned models take RGB bytes, without a separate normalization step.
    private ByteBuffer rgb(Bitmap image) {
        int side = image.getWidth();
        int[] pixels = new int[side * side];
        image.getPixels(pixels, 0, side, 0, 0, side, side);
        ByteBuffer input = ByteBuffer.allocateDirect(pixels.length * 3);
        for (int p : pixels) input.put((byte)(p >> 16)).put((byte)(p >> 8)).put((byte)p);
        input.rewind();
        return input;
    }

    String classify(String encoded) throws IOException {
        byte[] jpg = Base64.decode(encoded, Base64.NO_WRAP);
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(jpg, 0, jpg.length, options);
        if (options.outWidth != 320 || options.outHeight != 320) throw new IOException();
        Bitmap image = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
        if (image == null) throw new IOException();
        String item = detect(image);
        // A vegetable may be a side dish. Keep other confident single foods fast.
        if (item != null && !item.equals("broccoli") && !item.equals("carrot")) return item;
        try (Interpreter model = open("food.tflite")) {
            String[] labels = new String[2024];
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    assets.open("dishes.txt"), StandardCharsets.UTF_8))) {
                for (int i = 0; i < labels.length; i++) labels[i] = reader.readLine();
            }
            String main = bestDish(model, image, labels);
            if ("Bento".equals(main)) return item == null ? main : main + "|" + item;
            // On a weak whole-frame result, check overlapping regions only for meal context.
            // Never use a crop's dish as the name of the whole plate.
            if (main.isEmpty()) {
                for (int top : new int[]{0, 120}) {
                    Bitmap region = Bitmap.createBitmap(image, 60, top, 200, 200);
                    if ("Bento".equals(bestDish(model, region, labels)))
                        return item == null ? "Bento" : "Bento|" + item;
                }
            }
            return item != null ? item : main;
        }
    }

    private String bestDish(Interpreter model, Bitmap image, String[] labels) {
        byte[][] scores = new byte[1][labels.length];
        model.run(rgb(Bitmap.createScaledBitmap(image, 192, 192, true)), scores);
        int best = 0;
        for (int i = 1; i < scores[0].length; i++)
            if ((scores[0][i] & 255) > (scores[0][best] & 255)) best = i;
        // Quantized softmax scale is 1/256. Never substitute a lower-ranked dish.
        if (best == 0 || (scores[0][best] & 255) < 77) return "";
        return labels[best];
    }

    private String detect(Bitmap image) throws IOException {
        try (Interpreter model = open("detect.tflite")) {
            float[][] classes = new float[1][25], scores = new float[1][25];
            Map<Integer, Object> output = new HashMap<>();
            output.put(1, classes);
            output.put(2, scores);
            model.runForMultipleInputsOutputs(new Object[]{rgb(image)}, output);
            // Zero-based COCO IDs from the bundled labelmap. Keep distinct foods, never infer the portion.
            LinkedHashSet<String> items = new LinkedHashSet<>();
            for (int i = 0; i < scores[0].length; i++) {
                float score = scores[0][i];
                if (score < 0.55f) break;
                switch ((int)classes[0][i]) {
                    case 51: items.add("banana"); break;
                    case 52: items.add("apple"); break;
                    case 54: items.add("orange"); break;
                    case 55: if (score >= 0.62f) items.add("broccoli"); break;
                    case 56: if (score >= 0.62f) items.add("carrot"); break;
                    case 58: if (score >= 0.62f) items.add("pizza"); break;
                    default: break;
                }
            }
            return items.isEmpty() ? null : String.join("|", items);
        }
    }
}
