import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Sheet from './Sheet';
import Button from './Button';
import { parseTimeValue, toTimeValue } from '../../utils/date';
import { Colors, Fonts, Radius, Spacing, Typography } from '../../constants/theme';

const ITEM_HEIGHT = 44;
const VISIBLE_ITEMS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const MERIDIEMS = ['AM', 'PM'] as const;

type Meridiem = (typeof MERIDIEMS)[number];

const DEFAULT_TIME = '17:00';

interface TimeWheelSheetProps {
  visible: boolean;
  dayLabel: string;
  value: string | null;
  onConfirm: (value: string) => void;
  onClear: () => void;
  onCancel: () => void;
}

export default function TimeWheelSheet({
  visible,
  dayLabel,
  value,
  onConfirm,
  onClear,
  onCancel,
}: TimeWheelSheetProps) {
  const initial = useMemo(() => {
    const { hour, minute } = parseTimeValue(value ?? DEFAULT_TIME);
    const snappedMinute = Math.min(55, Math.round(minute / 5) * 5);
    return {
      hour12: hour % 12 === 0 ? 12 : hour % 12,
      minute: snappedMinute,
      meridiem: (hour < 12 ? 'AM' : 'PM') as Meridiem,
    };
  }, [value]);

  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [meridiem, setMeridiem] = useState<Meridiem>(initial.meridiem);

  useEffect(() => {
    if (!visible) return;
    setHour12(initial.hour12);
    setMinute(initial.minute);
    setMeridiem(initial.meridiem);
  }, [visible, initial]);

  return (
    <Sheet visible={visible} onClose={onCancel}>
      <View style={styles.header}>
        <Text style={styles.title}>Class time</Text>
        <Text style={styles.subtitle}>{dayLabel}</Text>
      </View>

      <View style={styles.wheelArea}>
        <View pointerEvents="none" style={styles.selectionBand} />
        <View style={styles.wheelRow} key={`${dayLabel}-${value ?? 'unset'}`}>
          <Wheel
            items={HOURS}
            selected={hour12}
            onSelect={setHour12}
            format={(h) => String(h)}
          />
          <Text style={styles.colon}>:</Text>
          <Wheel
            items={MINUTES}
            selected={minute}
            onSelect={setMinute}
            format={(m) => String(m).padStart(2, '0')}
          />
          <Wheel
            items={MERIDIEMS as unknown as Meridiem[]}
            selected={meridiem}
            onSelect={setMeridiem}
            format={(m) => m}
          />
        </View>
      </View>

      <View style={styles.footer}>
        <Button
          title={value ? 'Clear time' : 'Cancel'}
          variant="secondary"
          onPress={onClear}
          fullWidth={false}
          style={styles.footerButton}
        />
        <Button
          title="Done"
          variant="primary"
          onPress={() => onConfirm(toTimeValue(hour12, minute, meridiem))}
          fullWidth={false}
          style={styles.footerButton}
        />
      </View>
    </Sheet>
  );
}

function Wheel<T extends string | number>({
  items,
  selected,
  onSelect,
  format,
}: {
  items: T[];
  selected: T;
  onSelect: (item: T) => void;
  format: (item: T) => string;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const padding = (WHEEL_HEIGHT - ITEM_HEIGHT) / 2;

  useEffect(() => {
    const index = items.indexOf(selected);
    if (index < 0) return;
    const timer = setTimeout(() => {
      ref.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: false });
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const commit = (offsetY: number) => {
    const index = Math.round(offsetY / ITEM_HEIGHT);
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    if (items[clamped] !== selected) onSelect(items[clamped]);
  };

  return (
    <ScrollView
      ref={ref}
      style={styles.wheel}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      decelerationRate="fast"
      contentContainerStyle={{ paddingVertical: padding }}
      onMomentumScrollEnd={(e) => commit(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => commit(e.nativeEvent.contentOffset.y)}
    >
      {items.map((item) => {
        const active = item === selected;
        return (
          <Pressable
            key={String(item)}
            style={styles.wheelItem}
            onPress={() => {
              onSelect(item);
              ref.current?.scrollTo({ y: items.indexOf(item) * ITEM_HEIGHT, animated: true });
            }}
          >
            <Text style={[styles.wheelText, active && styles.wheelTextActive]}>
              {format(item)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: Spacing.sm,
  },
  title: {
    ...Typography.h1,
  },
  subtitle: {
    ...Typography.caption,
    marginTop: 2,
  },
  wheelArea: {
    height: WHEEL_HEIGHT,
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  selectionBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ITEM_HEIGHT,
    top: (WHEEL_HEIGHT - ITEM_HEIGHT) / 2,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  wheelRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  wheel: {
    width: 72,
    height: WHEEL_HEIGHT,
  },
  wheelItem: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelText: {
    color: Colors.textTertiary,
    fontFamily: Fonts.medium,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  wheelTextActive: {
    color: Colors.textPrimary,
    fontFamily: Fonts.semibold,
    fontSize: 20,
  },
  colon: {
    color: Colors.textSecondary,
    fontFamily: Fonts.semibold,
    fontSize: 20,
    marginHorizontal: -4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  footerButton: {
    flex: 1,
  },
});
