package com.k2fsa.sherpa.ncnn;

import android.content.res.AssetManager;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

// Field names and types are the JNI contract of sherpa-ncnn v2.1.15.
final class FeatureExtractorConfig {
    float sampleRate = 16000;
    int featureDim = 80;
}

final class ModelConfig {
    String encoderParam = "speech/encoder.param", encoderBin = "speech/encoder.bin";
    String decoderParam = "speech/decoder.param", decoderBin = "speech/decoder.bin";
    String joinerParam = "speech/joiner.param", joinerBin = "speech/joiner.bin";
    String tokens = "speech/tokens.txt";
    int numThreads = 2;
    boolean useGPU = false;
}

final class DecoderConfig {
    String method = "modified_beam_search";
    int numActivePaths = 4;
}

final class RecognizerConfig {
    FeatureExtractorConfig featConfig = new FeatureExtractorConfig();
    ModelConfig modelConfig = new ModelConfig();
    DecoderConfig decoderConfig = new DecoderConfig();
    boolean enableEndpoint = false;
    float rule1MinTrailingSilence = 2.4f, rule2MinTrailingSilence = 1, rule3MinUtteranceLength = 30;
    String hotwordsFile = "";
    float hotwordsScore = 1.5f;
}

public final class SherpaNcnn {
    static { System.loadLibrary("sherpa-ncnn-jni"); }
    private native long newFromAsset(AssetManager assets, RecognizerConfig config);
    private native void acceptWaveform(long ptr, float[] samples, float rate);
    private native void inputFinished(long ptr);
    private native boolean isReady(long ptr);
    private native void decode(long ptr);
    private native String getText(long ptr);
    private native void delete(long ptr);

    // One short utterance. Keep no model or audio alive between listening sessions.
    public String transcribe(AssetManager assets, byte[] pcm) {
        if (pcm.length == 0 || pcm.length % 2 != 0 || pcm.length > 6 * 32000)
            throw new IllegalArgumentException();
        ByteBuffer input = ByteBuffer.wrap(pcm).order(ByteOrder.LITTLE_ENDIAN);
        float[] samples = new float[pcm.length / 2 + 8000]; // flush the final streaming chunk
        for (int i = 0; input.hasRemaining(); i++) samples[i] = input.getShort() / 32768f;
        long ptr = newFromAsset(assets, new RecognizerConfig());
        if (ptr == 0) throw new IllegalStateException();
        try {
            acceptWaveform(ptr, samples, 16000);
            inputFinished(ptr);
            while (isReady(ptr)) decode(ptr);
            return getText(ptr);
        } finally {
            delete(ptr);
        }
    }
}
