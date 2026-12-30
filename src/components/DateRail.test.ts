import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import DateRail from './DateRail.vue';
import { addDays, dateKey, isSameDay, startOfDay } from '../utils';

const today = startOfDay(new Date());

/** jsdom에는 포인터 캡처가 없으므로 호출 여부를 기록하는 대역을 단다 */
const stubCapture = (el: Element) => {
  const capture = vi.fn();
  (el as HTMLElement).setPointerCapture = capture;
  return capture;
};

/** 테스트 환경에 PointerEvent가 없어 MouseEvent에 포인터 필드를 붙인다 */
const pointer = (type: string, clientX: number, buttons = type === 'pointerup' ? 0 : 1) =>
  Object.assign(new MouseEvent(type, { bubbles: true, button: 0, buttons, clientX }), {
    pointerId: 1,
    pointerType: 'mouse',
  });

describe('DateRail', () => {
  it('기본 61개 셀을 렌더링한다', () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today },
    });
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(61);
  });

  it('셀 클릭 시 자정 정규화된 날짜로 update:modelValue를 emit한다', async () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today },
    });

    const tomorrow = addDays(today, 1);
    await wrapper.find(`[data-vdr-key="${dateKey(tomorrow)}"]`).trigger('click');

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toHaveLength(1);
    const value = emitted![0][0] as Date;
    expect(isSameDay(value, tomorrow)).toBe(true);
    expect(value.getHours()).toBe(0);
    expect(wrapper.emitted('change')).toHaveLength(1);
  });

  it('선택된 셀과 오늘 셀에 상태 클래스를 붙인다', () => {
    const selected = addDays(today, 2);
    const wrapper = mount(DateRail, {
      props: { modelValue: selected },
    });

    expect(wrapper.find(`[data-vdr-key="${dateKey(selected)}"]`).classes()).toContain(
      'vdr__cell--selected'
    );
    expect(wrapper.find(`[data-vdr-key="${dateKey(today)}"]`).classes()).toContain(
      'vdr__cell--today'
    );
  });

  it('minDate/maxDate 밖 셀은 비활성화된다', () => {
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        minDate: addDays(today, -2),
        maxDate: addDays(today, 2),
        initialPastDays: 5,
        initialFutureDays: 5,
      },
    });

    // 범위 생성 자체가 min/max로 잘리므로 5개 셀만 남는다
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(5);
  });

  it('disabledDate 콜백으로 개별 날짜를 비활성화한다', async () => {
    const target = addDays(today, 1);
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        disabledDate: (d: Date) => isSameDay(d, target),
      },
    });

    const cell = wrapper.find(`[data-vdr-key="${dateKey(target)}"]`);
    expect(cell.attributes('disabled')).toBeDefined();

    await cell.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('locale에 따라 요일/월 표기가 바뀐다', () => {
    const ko = mount(DateRail, { props: { modelValue: today, locale: 'ko' } });
    const koCell = ko.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(koCell.find('.vdr__month').text()).toMatch(/월$/);

    const en = mount(DateRail, { props: { modelValue: today, locale: 'en' } });
    const enCell = en.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(enCell.find('.vdr__month').text()).toMatch(/^[A-Z][a-z]{2}$/);
  });

  it('formatters 오버라이드가 Intl 기본값보다 우선한다', () => {
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        formatters: { weekday: () => 'X' },
      },
    });
    expect(
      wrapper.find(`[data-vdr-key="${dateKey(today)}"]`).find('.vdr__weekday').text()
    ).toBe('X');
  });

  it('showMonth/showWeekday false면 해당 줄을 렌더링하지 않는다', () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today, showMonth: false, showWeekday: false },
    });

    const cell = wrapper.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(cell.find('.vdr__month').exists()).toBe(false);
    expect(cell.find('.vdr__weekday').exists()).toBe(false);
    expect(cell.find('.vdr__day').text()).toBe(String(today.getDate()));
  });

  it('showMonth/showWeekday 기본값은 true라 두 줄 모두 렌더링한다', () => {
    const wrapper = mount(DateRail, { props: { modelValue: today } });

    const cell = wrapper.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(cell.find('.vdr__month').exists()).toBe(true);
    expect(cell.find('.vdr__weekday').exists()).toBe(true);
  });

  it('ArrowRight 키로 다음 날을 선택한다', async () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today },
    });

    await wrapper.find('.vdr__scroller').trigger('keydown', { key: 'ArrowRight' });

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toHaveLength(1);
    expect(isSameDay(emitted![0][0] as Date, addDays(today, 1))).toBe(true);
  });

  it('드래그 임계값 전에는 포인터를 캡처하지 않고 클릭으로 선택된다', async () => {
    const wrapper = mount(DateRail, { props: { modelValue: today }, attachTo: document.body });
    const capture = stubCapture(wrapper.find('.vdr__scroller').element);
    const cell = wrapper.find(`[data-vdr-key="${dateKey(addDays(today, 1))}"]`).element as HTMLElement;

    cell.dispatchEvent(pointer('pointerdown', 100));
    cell.dispatchEvent(pointer('pointermove', 103));
    cell.dispatchEvent(pointer('pointerup', 103));
    cell.click();

    expect(capture).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
    wrapper.unmount();
  });

  it('드래그하면 레일 밖에서도 스크롤되고 직후의 클릭만 무시한다', async () => {
    const wrapper = mount(DateRail, { props: { modelValue: today }, attachTo: document.body });
    const el = wrapper.find('.vdr__scroller').element as HTMLElement;
    const capture = stubCapture(el);
    const cell = wrapper.find(`[data-vdr-key="${dateKey(addDays(today, 1))}"]`).element as HTMLElement;
    el.scrollLeft = 200;

    cell.dispatchEvent(pointer('pointerdown', 100));
    expect(capture).not.toHaveBeenCalled();
    // 첫 이동부터 레일 밖: 스크롤 컨테이너는 이 이벤트를 받지 못한다
    document.body.dispatchEvent(pointer('pointermove', 60));
    expect(capture).toHaveBeenCalledWith(1);
    expect(el.scrollLeft).toBe(240);

    document.body.dispatchEvent(pointer('pointerup', 60));
    cell.click();
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();

    // 손을 뗀 뒤의 이동은 스크롤하지 않고, 다음 클릭은 정상 선택이다
    document.body.dispatchEvent(pointer('pointermove', 20));
    expect(el.scrollLeft).toBe(240);
    cell.click();
    expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
    wrapper.unmount();
  });

  it('드래그 중 왼쪽에 셀이 추가되어 스크롤이 보정돼도 포인터를 계속 따라간다', () => {
    const wrapper = mount(DateRail, { props: { modelValue: today } });
    const scroller = wrapper.find('.vdr__scroller').element;
    stubCapture(scroller);
    scroller.scrollLeft = 150;

    scroller.dispatchEvent(pointer('pointerdown', 100));
    window.dispatchEvent(pointer('pointermove', 180));
    expect(scroller.scrollLeft).toBe(70);

    scroller.scrollLeft += 896; // loadPast()의 보정
    window.dispatchEvent(pointer('pointermove', 190));
    expect(scroller.scrollLeft).toBe(956);
    window.dispatchEvent(pointer('pointerup', 190));
    wrapper.unmount();
  });

  it('클릭한 셀이 포커스를 받아 이어지는 화살표 키가 동작한다', async () => {
    // Safari처럼 클릭만으로는 포커스가 옮겨가지 않는 환경 (jsdom의 click()도 그렇다)
    const wrapper = mount(DateRail, { props: { modelValue: today }, attachTo: document.body });
    const cell = wrapper.find(`[data-vdr-key="${dateKey(addDays(today, 1))}"]`);
    await cell.trigger('click');
    expect(document.activeElement).toBe(cell.element);
    wrapper.unmount();
  });

  it('pointerup을 놓쳐도 버튼을 뗀 이동에는 스크롤하지 않는다', () => {
    const wrapper = mount(DateRail, { props: { modelValue: today }, attachTo: document.body });
    const el = wrapper.find('.vdr__scroller').element as HTMLElement;
    el.scrollLeft = 200;

    el.dispatchEvent(pointer('pointerdown', 100));
    document.body.dispatchEvent(pointer('pointermove', 60));
    expect(el.scrollLeft).toBe(240);
    document.body.dispatchEvent(pointer('pointermove', 20, 0));
    document.body.dispatchEvent(pointer('pointermove', 10, 1));
    expect(el.scrollLeft).toBe(240);
    wrapper.unmount();
  });

  it('positioned 조상 안에서도 컨테이너 기준으로 선택 셀을 가운데에 맞춘다', async () => {
    const wrapper = mount(DateRail, { props: { modelValue: today }, attachTo: document.body });
    const el = wrapper.find('.vdr__scroller').element as HTMLElement;
    const cell = wrapper.find(`[data-vdr-key="${dateKey(today)}"]`).element as HTMLElement;
    // 레일이 280px 사이드바 오른쪽에 있는 배치. 둘 다 body 기준 offsetLeft를 갖는다
    const layout = (node: HTMLElement, values: Record<string, unknown>) => {
      for (const [name, value] of Object.entries(values)) {
        Object.defineProperty(node, name, { configurable: true, value });
      }
    };
    layout(el, { offsetLeft: 280, clientWidth: 400, offsetParent: document.body });
    layout(cell, { offsetLeft: 280 + 1000, offsetWidth: 60, offsetParent: document.body });
    const scrollTo = vi.fn();
    el.scrollTo = scrollTo;

    await wrapper.vm.scrollToSelected('auto');
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 1000 - 200 + 30, behavior: 'auto' });
    wrapper.unmount();
  });

  const press = async (props: Record<string, unknown>, key: string) => {
    const wrapper = mount(DateRail, { props: { modelValue: today, ...props } });
    await wrapper.find('.vdr__scroller').trigger('keydown', { key });
    return wrapper.emitted('update:modelValue')?.map(([d]) => dateKey(d as Date));
  };
  const between = (from: number, to: number) => (d: Date) =>
    d >= addDays(today, from) && d <= addDays(today, to);

  it('화살표 키는 비활성 날짜를 건너뛴다', async () => {
    expect(await press({ disabledDate: between(1, 2) }, 'ArrowRight')).toEqual([
      dateKey(addDays(today, 3)),
    ]);
    expect(await press({ disabledDate: between(-2, -1) }, 'ArrowLeft')).toEqual([
      dateKey(addDays(today, -3)),
    ]);
  });

  it('화살표 키는 건너뛸 때도 maxDate를 넘지 않고, 전부 비활성이면 아무것도 하지 않는다', async () => {
    const maxDate = addDays(today, 2);
    expect(await press({ disabledDate: between(1, 2), maxDate }, 'ArrowRight')).toBeUndefined();
    expect(await press({ disabledDate: () => true }, 'ArrowRight')).toBeUndefined();
  });

  it('Home은 오늘이 비활성이면 이후, 없으면 이전의 가장 가까운 날짜를 선택한다', async () => {
    const modelValue = addDays(today, -5);
    expect(await press({ modelValue, disabledDate: between(0, 1) }, 'Home')).toEqual([
      dateKey(addDays(today, 2)),
    ]);
    expect(
      await press({ modelValue, disabledDate: between(0, 1), maxDate: addDays(today, 1) }, 'Home')
    ).toEqual([dateKey(addDays(today, -1))]);
  });

  it('마운트 후 바뀐 minDate/maxDate가 렌더 범위에 반영된다', async () => {
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        minDate: addDays(today, -2),
        maxDate: addDays(today, 2),
        initialPastDays: 5,
        initialFutureDays: 5,
      },
    });
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(5);

    await wrapper.setProps({ maxDate: addDays(today, 60) });
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(2 + 1 + 5);

    await wrapper.setProps({ minDate: today, maxDate: addDays(today, 3) });
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(4);
    expect(wrapper.findAll('[data-disabled]')).toHaveLength(0);
  });

  it('cell 슬롯으로 셀 전체를 교체할 수 있다', () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today },
      slots: {
        cell: `<template #cell="{ date }"><em class="custom">{{ date.getDate() }}</em></template>`,
      },
    });
    expect(wrapper.findAll('.custom')).toHaveLength(61);
  });

  it('data-selected/data-today/data-disabled 속성을 노출한다', () => {
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        disabledDate: (d: Date) => isSameDay(d, addDays(today, 1)),
      },
    });

    const selectedCell = wrapper.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(selectedCell.attributes('data-selected')).toBe('true');
    expect(selectedCell.attributes('data-today')).toBe('true');

    const disabledCell = wrapper.find(`[data-vdr-key="${dateKey(addDays(today, 1))}"]`);
    expect(disabledCell.attributes('data-disabled')).toBe('true');
    expect(disabledCell.attributes('data-selected')).toBeUndefined();
  });

  it('unstyled + cellClass로 기본 스타일 없이 Tailwind식 클래스를 입힌다', () => {
    const wrapper = mount(DateRail, {
      props: {
        modelValue: today,
        unstyled: true,
        cellClass: ({ selected }: { selected: boolean }) =>
          selected ? 'rounded bg-blue-500' : 'rounded',
      },
    });

    const cell = wrapper.find(`[data-vdr-key="${dateKey(today)}"]`);
    expect(cell.classes()).not.toContain('vdr__cell');
    expect(cell.classes()).toContain('bg-blue-500');
    expect(
      wrapper.find(`[data-vdr-key="${dateKey(addDays(today, 1))}"]`).classes()
    ).not.toContain('bg-blue-500');
  });

  it('세로 휠을 가로 스크롤로 변환한다', async () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today },
    });
    const scroller = wrapper.find('.vdr__scroller');
    const el = scroller.element as HTMLElement;
    el.scrollLeft = 0;

    await scroller.trigger('wheel', { deltaY: 120, deltaX: 0 });
    expect(el.scrollLeft).toBe(120);
  });

  it('modelValue가 현재 범위 밖이면 범위를 확장해 렌더링한다', async () => {
    const wrapper = mount(DateRail, {
      props: { modelValue: today, initialPastDays: 5, initialFutureDays: 5 },
    });
    expect(wrapper.findAll('.vdr__cell')).toHaveLength(11);

    const far = addDays(today, 50);
    await wrapper.setProps({ modelValue: far });
    await new Promise((r) => setTimeout(r, 0));

    expect(wrapper.find(`[data-vdr-key="${dateKey(far)}"]`).exists()).toBe(true);
  });
});
