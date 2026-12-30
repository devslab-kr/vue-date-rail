import type { Ref } from 'vue';

/** 이 거리(px)를 넘게 움직여야 클릭이 아니라 드래그로 본다 */
const DRAG_THRESHOLD = 4;

/**
 * 데스크톱 입력 지원: 세로 휠 → 가로 스크롤 변환 + 마우스 드래그 스크롤.
 * 터치는 브라우저 네이티브 스크롤에 맡기고 마우스 포인터만 처리한다.
 * 드래그 후 발생하는 click은 capture 단계에서 삼켜 셀이 오선택되지 않게 한다.
 *
 * 포인터 캡처는 드래그로 확정된 뒤에만 건다. pointerdown에서 바로 캡처하면 Chromium이
 * 이어지는 click의 대상을 셀이 아닌 스크롤 컨테이너로 바꿔 단순 클릭으로 선택할 수 없다.
 * 캡처 전에 포인터가 레일을 벗어나는 경우는 누르고 있는 동안만 붙는 window 리스너가 받는다.
 */
export function useDragScroll(containerRef: Ref<HTMLElement | null>) {
  let dragging = false;
  let dragged = false;
  let pointerId = -1;
  let startX = 0;
  let startScrollLeft = 0;
  let lastScrollLeft = 0;

  const onWheel = (event: WheelEvent) => {
    const el = containerRef.value;
    if (!el) return;
    // 트랙패드 가로 제스처(deltaX 우세)는 네이티브에 맡긴다
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    el.scrollLeft += event.deltaY;
  };

  const onPointerDown = (event: PointerEvent) => {
    dragged = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = containerRef.value;
    if (!el) return;
    dragging = true;
    pointerId = event.pointerId;
    startX = event.clientX;
    startScrollLeft = lastScrollLeft = el.scrollLeft;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    // 대화상자나 창 전환으로 pointerup을 놓쳤다면, 버튼을 뗀 채로 레일이 따라 움직이지 않게 끝낸다
    if (!(event.buttons & 1)) {
      onPointerUp(event);
      return;
    }
    const el = containerRef.value;
    if (!el) return;
    const dx = event.clientX - startX;
    if (!dragged) {
      if (Math.abs(dx) <= DRAG_THRESHOLD) return;
      dragged = true;
      try {
        el.setPointerCapture?.(event.pointerId);
      } catch {
        // 비활성 pointerId(합성 이벤트 등)면 캡처 없이 진행
      }
    }
    // 드래그 중에 왼쪽으로 셀이 추가되면 레일이 scrollLeft를 그만큼 보정한다. 그 이동분을 기준점에
    // 반영하지 않으면 보정이 되돌려져 추가된 폭만큼 화면이 튄다.
    startScrollLeft += el.scrollLeft - lastScrollLeft;
    el.scrollLeft = startScrollLeft - dx;
    lastScrollLeft = el.scrollLeft;
  };

  const onPointerUp = (event?: PointerEvent) => {
    if (!dragging || (event && event.pointerId !== pointerId)) return;
    dragging = false;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    // 드래그의 click은 pointerup 직후 같은 태스크에서 온다. 레일 밖에서 놓으면 오지 않을 수
    // 있으므로, 남은 표시가 다음 클릭(키보드 포함)을 삼키지 않게 지운다.
    if (dragged) {
      setTimeout(() => {
        if (!dragging) dragged = false;
      });
    }
  };

  const onClickCapture = (event: MouseEvent) => {
    if (!dragged) return;
    // 드래그 직후의 click은 선택이 아니라 스크롤 종료다
    event.preventDefault();
    event.stopPropagation();
    dragged = false;
  };

  return { onWheel, onPointerDown, onPointerMove, onPointerUp, onClickCapture };
}
