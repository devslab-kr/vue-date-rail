import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import MonthRail from './MonthRail.vue';
import { addMonths, isSameMonth, monthKey, startOfMonth } from '../utils';

const thisMonth = startOfMonth(new Date());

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

describe('MonthRail', () => {
  it('기본 25개(과거 12 + 현재 + 미래 12) 셀을 렌더링한다', () => {
    const wrapper = mount(MonthRail, {
      props: { modelValue: thisMonth },
    });
    expect(wrapper.findAll('.vmr__item')).toHaveLength(25);
  });

  it('클릭 시 월 1일로 정규화된 값을 emit한다', async () => {
    const wrapper = mount(MonthRail, {
      props: { modelValue: thisMonth },
    });

    const nextMonth = addMonths(thisMonth, 1);
    await wrapper.find(`[data-vmr-key="${monthKey(nextMonth)}"]`).trigger('click');

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toHaveLength(1);
    const value = emitted![0][0] as Date;
    expect(isSameMonth(value, nextMonth)).toBe(true);
    expect(value.getDate()).toBe(1);
  });

  it('선택된 월과 현재 월에 상태 클래스를 붙인다', () => {
    const selected = addMonths(thisMonth, 2);
    const wrapper = mount(MonthRail, {
      props: { modelValue: selected },
    });

    expect(wrapper.find(`[data-vmr-key="${monthKey(selected)}"]`).classes()).toContain(
      'vmr__item--selected'
    );
    expect(wrapper.find(`[data-vmr-key="${monthKey(thisMonth)}"]`).classes()).toContain(
      'vmr__item--current'
    );
  });

  it('modelValue가 기본 범위 밖이면 범위를 확장한다', () => {
    const far = addMonths(thisMonth, 20);
    const wrapper = mount(MonthRail, {
      props: { modelValue: far },
    });
    // 과거 12 + 현재 + 미래 20
    expect(wrapper.findAll('.vmr__item')).toHaveLength(33);
    expect(wrapper.find(`[data-vmr-key="${monthKey(far)}"]`).exists()).toBe(true);
  });

  it('locale에 따라 라벨이 바뀐다', () => {
    const ko = mount(MonthRail, { props: { modelValue: thisMonth, locale: 'ko' } });
    expect(ko.find(`[data-vmr-key="${monthKey(thisMonth)}"]`).text()).toMatch(/\d+년 \d+월/);

    const en = mount(MonthRail, { props: { modelValue: thisMonth, locale: 'en' } });
    expect(en.find(`[data-vmr-key="${monthKey(thisMonth)}"]`).text()).toMatch(/[A-Z][a-z]+ \d{4}/);
  });

  it('드래그 임계값 전에는 포인터를 캡처하지 않고 클릭으로 선택된다', async () => {
    const wrapper = mount(MonthRail, { props: { modelValue: thisMonth }, attachTo: document.body });
    const capture = stubCapture(wrapper.find('.vmr__scroller').element);
    const cell = wrapper.find(`[data-vmr-key="${monthKey(addMonths(thisMonth, 1))}"]`).element as HTMLElement;

    cell.dispatchEvent(pointer('pointerdown', 100));
    cell.dispatchEvent(pointer('pointermove', 103));
    cell.dispatchEvent(pointer('pointerup', 103));
    cell.click();

    expect(capture).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
    wrapper.unmount();
  });

  it('드래그하면 레일 밖에서도 스크롤되고 직후의 클릭만 무시한다', async () => {
    const wrapper = mount(MonthRail, { props: { modelValue: thisMonth }, attachTo: document.body });
    const el = wrapper.find('.vmr__scroller').element as HTMLElement;
    const capture = stubCapture(el);
    const cell = wrapper.find(`[data-vmr-key="${monthKey(addMonths(thisMonth, 1))}"]`).element as HTMLElement;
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

  it('positioned 조상 안에서도 컨테이너 기준으로 선택 셀을 가운데에 맞춘다', async () => {
    const wrapper = mount(MonthRail, { props: { modelValue: thisMonth }, attachTo: document.body });
    const el = wrapper.find('.vmr__scroller').element as HTMLElement;
    const cell = wrapper.find(`[data-vmr-key="${monthKey(thisMonth)}"]`).element as HTMLElement;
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

  it('ArrowLeft 키로 이전 월을 선택한다', async () => {
    const wrapper = mount(MonthRail, {
      props: { modelValue: thisMonth },
    });

    await wrapper.find('.vmr__scroller').trigger('keydown', { key: 'ArrowLeft' });

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toHaveLength(1);
    expect(isSameMonth(emitted![0][0] as Date, addMonths(thisMonth, -1))).toBe(true);
  });
});
