import { computed, nextTick, ref, watch, type Ref } from 'vue';
import type { UseDateRailOptions } from '../types';
import {
  addDays,
  clampDate,
  dateKey,
  generateDates,
  offsetLeftWithin,
  startOfDay,
} from '../utils';

export interface UseDateRailReturn {
  /** 가로 스크롤 컨테이너에 바인딩할 ref */
  containerRef: Ref<HTMLElement | null>;
  /** 현재 렌더 범위의 날짜 배열 (자정 정규화) */
  dates: Ref<Date[]>;
  rangeStart: Ref<Date>;
  rangeEnd: Ref<Date>;
  canLoadPast: Ref<boolean>;
  canLoadFuture: Ref<boolean>;
  /** center 기준으로 범위를 (재)생성한다 */
  initialize: (center?: Date) => void;
  loadPast: () => Promise<void>;
  loadFuture: () => Promise<void>;
  /** 컨테이너의 scroll 이벤트에 바인딩할 핸들러 (무한 스크롤 트리거) */
  handleScroll: () => void;
  /** 해당 날짜 셀이 범위 밖이면 범위를 확장한다 */
  ensureInRange: (date: Date) => void;
  /** 해당 날짜 셀을 컨테이너 중앙으로 스크롤한다 */
  scrollToDate: (date: Date, behavior?: ScrollBehavior) => Promise<void>;
  /** center 기준으로 리셋 후 해당 셀로 스크롤한다 */
  reset: (center?: Date) => Promise<void>;
}

/**
 * 옵션은 쓰는 시점마다 읽는다. reactive 객체(컴포넌트 props 등)를 넘기면 이후의 변경도
 * 반영된다. minDate/maxDate는 바뀌는 즉시 렌더 범위에, loadMoreDays는 다음 로드에,
 * initialPastDays/initialFutureDays는 다음 initialize/reset에 적용된다.
 */
export function useDateRail(options: UseDateRailOptions = {}): UseDateRailReturn {
  const pastDays = () => options.initialPastDays ?? 30;
  const futureDays = () => options.initialFutureDays ?? 30;
  const loadMoreDays = () => options.loadMoreDays ?? 14;
  const scrollThreshold = () => options.scrollThreshold ?? 100;
  const cooldownMs = () => options.cooldownMs ?? 300;
  const minDate = computed(() => options.minDate && startOfDay(options.minDate));
  const maxDate = computed(() => options.maxDate && startOfDay(options.maxDate));

  const containerRef = ref<HTMLElement | null>(null);
  const dates = ref<Date[]>([]);
  const rangeStart = ref<Date>(startOfDay(new Date()));
  const rangeEnd = ref<Date>(startOfDay(new Date()));

  /** 마지막으로 요청된 기준 날짜. min/max가 바뀌면 이 주변을 다시 채운다 */
  let center = rangeStart.value;
  let initialized = false;

  const isLoading = ref(false);
  const cooldown = ref(false);

  const canLoadPast = computed(() => !minDate.value || rangeStart.value > minDate.value);
  const canLoadFuture = computed(() => !maxDate.value || rangeEnd.value < maxDate.value);

  function initialize(date: Date = new Date()) {
    center = startOfDay(date);
    initialized = true;
    // 기준 날짜가 min/max 밖이면 경계를 기준으로 채운다. 그대로 두면 경계 셀 하나만 남는다
    const c = clampDate(center, minDate.value, maxDate.value);
    rangeStart.value = clampDate(addDays(c, -pastDays()), minDate.value, maxDate.value);
    rangeEnd.value = clampDate(addDays(c, futureDays()), minDate.value, maxDate.value);
    dates.value = generateDates(rangeStart.value, rangeEnd.value);
  }

  /**
   * 바뀐 min/max에 렌더 범위를 맞춘다. 경계 밖은 잘라내고, 넓어진 쪽은 초기 범위만큼 채운다.
   * 끝에 닿아 있으면 scroll 이벤트가 더 나지 않으므로 무한 스크롤에만 맡길 수 없다.
   */
  async function applyBounds() {
    // dates가 비었는지로 판단하지 않는다. min > max를 잠시 거치면 비었다가 다시 채워져야 한다
    if (!initialized) return;
    const min = minDate.value;
    const max = maxDate.value;
    const c = clampDate(center, min, max);
    const past = addDays(c, -pastDays());
    const future = addDays(c, futureDays());
    const start = clampDate(past < rangeStart.value ? past : rangeStart.value, min, max);
    const end = clampDate(future > rangeEnd.value ? future : rangeEnd.value, min, max);

    // 앞쪽 셀 수가 바뀌어도 화면이 튀지 않게, 양쪽 범위에 다 있는 셀을 기준으로 보정한다
    const el = containerRef.value;
    const kept = start > rangeStart.value ? start : rangeStart.value;
    const anchorLeft = () => {
      const cell = el?.querySelector<HTMLElement>(`[data-vdr-key="${dateKey(kept)}"]`);
      return el && cell ? offsetLeftWithin(el, cell) : null;
    };
    const before = anchorLeft();
    const oldScrollLeft = el?.scrollLeft ?? 0;

    rangeStart.value = start;
    rangeEnd.value = end;
    dates.value = generateDates(start, end);

    await nextTick();
    const after = anchorLeft();
    if (el && before !== null && after !== null && after !== before) {
      el.scrollLeft = oldScrollLeft + after - before;
    }
  }

  // 같은 날을 가리키는 새 Date 객체(인라인 new Date() 등)에는 반응하지 않도록 값으로 비교한다
  watch([() => minDate.value?.getTime(), () => maxDate.value?.getTime()], applyBounds);

  async function loadPast() {
    if (isLoading.value || !canLoadPast.value) return;
    isLoading.value = true;

    // 왼쪽에 셀이 추가되면 그만큼 스크롤 위치를 보정해야 화면이 튀지 않는다
    const el = containerRef.value;
    const oldScrollLeft = el?.scrollLeft ?? 0;
    const oldScrollWidth = el?.scrollWidth ?? 0;

    const newStart = clampDate(addDays(rangeStart.value, -loadMoreDays()), minDate.value, undefined);
    const prepended = generateDates(newStart, addDays(rangeStart.value, -1));
    dates.value = [...prepended, ...dates.value];
    rangeStart.value = startOfDay(newStart);

    await nextTick();
    if (el) {
      el.scrollLeft = oldScrollLeft + (el.scrollWidth - oldScrollWidth);
    }
    isLoading.value = false;
  }

  async function loadFuture() {
    if (isLoading.value || !canLoadFuture.value) return;
    isLoading.value = true;

    const newEnd = clampDate(addDays(rangeEnd.value, loadMoreDays()), undefined, maxDate.value);
    dates.value = [...dates.value, ...generateDates(addDays(rangeEnd.value, 1), newEnd)];
    rangeEnd.value = startOfDay(newEnd);

    await nextTick();
    isLoading.value = false;
  }

  function handleScroll() {
    if (cooldown.value) return;
    const el = containerRef.value;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const nearStart = scrollLeft < scrollThreshold();
    const nearEnd = scrollLeft + clientWidth > scrollWidth - scrollThreshold();
    if (!nearStart && !nearEnd) return;

    cooldown.value = true;
    const job = nearStart ? loadPast() : loadFuture();
    job.finally(() => {
      setTimeout(() => {
        cooldown.value = false;
      }, cooldownMs());
    });
  }

  function ensureInRange(date: Date) {
    center = startOfDay(date);
    const d = startOfDay(clampDate(date, minDate.value, maxDate.value));
    if (d < rangeStart.value) {
      dates.value = [...generateDates(d, addDays(rangeStart.value, -1)), ...dates.value];
      rangeStart.value = d;
    } else if (d > rangeEnd.value) {
      dates.value = [...dates.value, ...generateDates(addDays(rangeEnd.value, 1), d)];
      rangeEnd.value = d;
    }
  }

  async function scrollToDate(date: Date, behavior: ScrollBehavior = 'smooth') {
    await nextTick();
    const el = containerRef.value;
    if (!el || typeof el.scrollTo !== 'function') return;

    const target = el.querySelector<HTMLElement>(`[data-vdr-key="${dateKey(date)}"]`);
    if (!target) return;

    const left = offsetLeftWithin(el, target) - el.clientWidth / 2 + target.offsetWidth / 2;
    el.scrollTo({ left, behavior });
  }

  async function reset(date: Date = new Date()) {
    initialize(date);
    await nextTick();
    await scrollToDate(startOfDay(clampDate(date, minDate.value, maxDate.value)), 'auto');
  }

  return {
    containerRef,
    dates,
    rangeStart,
    rangeEnd,
    canLoadPast,
    canLoadFuture,
    initialize,
    loadPast,
    loadFuture,
    handleScroll,
    ensureInRange,
    scrollToDate,
    reset,
  };
}
