package cn.shiguang.kitchen;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

/** Scheduling policy shared by all four reminders. Clock values use local minutes. */
final class ReminderPlan {
    final int start, end, days, quietFrom, quietTo;

    ReminderPlan(int start, int end, int days, int quietFrom, int quietTo) {
        if (start < 0 || end > 1439 || end - start < 20 || days < 1 || days > 127 ||
                quietFrom < 0 || quietFrom > 1439 || quietTo < 0 || quietTo > 1439)
            throw new IllegalArgumentException("请检查时段和星期");
        this.start = start;
        this.end = end;
        this.days = days;
        this.quietFrom = quietFrom;
        this.quietTo = quietTo;
        if (minutes(start).isEmpty()) throw new IllegalArgumentException("提醒与免打扰时间重合");
    }

    boolean allowed(int minute) {
        if (minute < start || minute >= end) return false;
        if (quietFrom == quietTo) return true;
        return quietFrom < quietTo ? minute < quietFrom || minute >= quietTo :
                minute >= quietTo && minute < quietFrom;
    }

    boolean includes(ZonedDateTime time) {
        return (days & (1 << (time.getDayOfWeek().getValue() - 1))) != 0
                && allowed(time.getHour() * 60 + time.getMinute());
    }

    // Leave ten minutes for Android's inexact delivery window.
    private List<Integer> minutes(int earliest) {
        List<Integer> candidates = new ArrayList<>();
        int continuous = 0;
        for (int m = end - 1; m >= Math.max(earliest, start); m--) {
            continuous = allowed(m) ? continuous + 1 : 0;
            if (continuous >= 10) candidates.add(m);
        }
        return candidates;
    }

    long next(ZonedDateTime now, String finished, Random random) {
        for (int offset = 0; offset <= 8; offset++) {
            LocalDate day = now.toLocalDate().plusDays(offset);
            if (day.toString().equals(finished) || (days & (1 << (day.getDayOfWeek().getValue() - 1))) == 0)
                continue;
            int earliest = offset == 0 ? now.getHour() * 60 + now.getMinute() + 1 : start;
            List<Integer> choices = minutes(earliest);
            while (!choices.isEmpty()) {
                int minute = choices.remove(random.nextInt(choices.size()));
                ZonedDateTime time = day.atTime(LocalTime.of(minute / 60, minute % 60)).atZone(now.getZone());
                if (time.isAfter(now) && includes(time)) return time.toInstant().toEpochMilli();
            }
        }
        throw new IllegalStateException("没有可用的提醒时间");
    }

    // Keep a shuffled queue on the device. At the cycle boundary, avoid the previous line.
    static List<Integer> refill(int count, int last, Random random) {
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < count; i++) order.add(i);
        Collections.shuffle(order, random);
        if (count > 1 && order.get(0) == last) Collections.swap(order, 0, 1);
        return order;
    }
}
