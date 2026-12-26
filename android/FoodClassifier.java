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
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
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

    // All three models take RGB bytes, without a separate normalization step.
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
        if (options.outWidth != 513 || options.outHeight != 513) throw new IOException();
        Bitmap image = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
        if (image == null) throw new IOException();
        String item = detect(Bitmap.createScaledBitmap(image, 320, 320, true));
        // A vegetable may be a side dish. Keep other confident single foods fast.
        if (item != null && !item.equals("broccoli") && !item.equals("carrot")) return item;
        String main;
        try (Interpreter model = open("food.tflite")) {
            main = bestDish(model, image);
        }
        // Preserve confident single dishes. Look for separate ingredients on uncertain plates.
        if (item == null && !main.isEmpty() && !"Bento".equals(main)) return main;
        String fallback = item != null ? item : main;
        try (Interpreter segment = open("segment.tflite")) {
            ByteBuffer output = ByteBuffer.allocateDirect(segment.getOutputTensor(0).numBytes())
                    .order(ByteOrder.nativeOrder());
            segment.run(rgb(image), output);
            output.rewind();
            return mealGroups(output.asFloatBuffer(), item, main);
        } catch (IOException | RuntimeException e) {
            return fallback;
        }
    }

    // Google Mobile Food Segmenter V1 labelmap.txt. Pixel area is never a weight estimate.
    private static String mealGroups(FloatBuffer scores, String item, String main) {
        int pixels = scores.remaining() / 26;
        int veg = 0, meat = 0, egg = 0, rice = 0, noodles = 0, fish = 0;
        for (int i = 0; i < pixels * 26; i += 26) {
            if (scores.get(i+1) + scores.get(i+2) + scores.get(i+3) + scores.get(i+4) > .5f) veg++;
            if (scores.get(i+6) + scores.get(i+7) > .5f) meat++;
            if (scores.get(i+8) > .5f) fish++;
            if (scores.get(i+9) > .5f) egg++;
            if (scores.get(i+12) > .5f) rice++;
            if (scores.get(i+13) > .5f) noodles++;
        }
        // Ignore small specks. Never infer a specific meat, cut, cooking style or side dish.
        int min = Math.max(1, (pixels + 49) / 50);
        StringBuilder groups = new StringBuilder();
        if (rice >= min && rice > noodles) groups.append("|grain");
        else if (noodles >= min && noodles > rice) groups.append("|noodles");
        if (meat >= min) groups.append("|meat");
        else if (fish >= min && veg >= min) groups.append("|seafood");
        if (egg >= min) groups.append("|egg");
        if (groups.length() == 0 && item != null && !"Bento".equals(main)) return item;
        if (item != null) groups.append("|").append(item);
        else if (veg >= min) groups.append("|veg");
        return groups.length() > 0 ? "Bento" + groups : main;
    }

    private String bestDish(Interpreter model, Bitmap image) throws IOException {
        byte[][] scores = new byte[1][2024];
        model.run(rgb(Bitmap.createScaledBitmap(image, 192, 192, true)), scores);
        int best = 0;
        for (int i = 1; i < scores[0].length; i++)
            if ((scores[0][i] & 255) > (scores[0][best] & 255)) best = i;
        // Scores below 0.4 (scale 1/256) go to segmentation, never to a runner-up dish.
        if (best == 0 || (scores[0][best] & 255) < 103) return "";
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                assets.open("dishes.txt"), StandardCharsets.UTF_8))) {
            for (int i = 0; i < best; i++) reader.readLine();
            return reader.readLine();
        }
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
