import type { InputState } from '../types';

const PREVENT_DEFAULT_CODES = new Set([
  'Tab',
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export class InputManager {
  private readonly physicalKeys = new Set<string>();
  private readonly virtualKeys = new Set<string>();
  private readonly justPressed = new Set<string>();
  private readonly justReleased = new Set<string>();

  private mouseBashHeld = false;
  private mouseBashPressed = false;
  private mouseBashReleased = false;
  private mouseAttackPressed = false;

  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private pointerActive = false;

  private readonly targetElement: Window | HTMLElement | null;
  private readonly shouldPreventDefault: () => boolean;
  private disposed = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onMouseDownBound: (e: MouseEvent) => void;
  private readonly onMouseUpBound: (e: MouseEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(
    targetElement?: Window | HTMLElement | null,
    shouldPreventDefault?: () => boolean,
  ) {
    this.targetElement = targetElement ?? null;
    this.shouldPreventDefault = shouldPreventDefault ?? (() => true);

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onContextMenuBound = this.handleContextMenu.bind(this);
    this.onBlurBound = this.clearAll.bind(this);

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDownBound, { passive: false });
      window.addEventListener('keyup', this.onKeyUpBound);
      window.addEventListener('mousedown', this.onMouseDownBound);
      window.addEventListener('mouseup', this.onMouseUpBound);
      window.addEventListener('pointermove', this.onPointerMoveBound);
      window.addEventListener('blur', this.onBlurBound);

      const contextTarget: EventTarget = this.targetElement ?? window;
      contextTarget.addEventListener(
        'contextmenu',
        this.onContextMenuBound as EventListener,
      );
    }
  }

  private isDown(code: string): boolean {
    return this.physicalKeys.has(code) || this.virtualKeys.has(code);
  }

  private isCanvasTarget(target: EventTarget | null): boolean {
    if (!target) return false;
    if (
      typeof HTMLCanvasElement !== 'undefined' &&
      this.targetElement instanceof HTMLCanvasElement
    ) {
      return target === this.targetElement;
    }
    if (typeof HTMLCanvasElement !== 'undefined') {
      return target instanceof HTMLCanvasElement;
    }
    return false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.disposed) return;

    if (PREVENT_DEFAULT_CODES.has(e.code) && this.shouldPreventDefault()) {
      e.preventDefault();
    }

    if (e.repeat) return;

    const wasDown = this.isDown(e.code);
    this.physicalKeys.add(e.code);
    if (!wasDown) {
      this.justPressed.add(e.code);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (this.disposed) return;

    const wasDown = this.isDown(e.code);
    this.physicalKeys.delete(e.code);
    if (wasDown && !this.isDown(e.code)) {
      this.justReleased.add(e.code);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.disposed) return;
    if (e.button === 0) {
      if (this.isCanvasTarget(e.target)) {
        this.mouseAttackPressed = true;
        this.updatePointerFromCoords(e.clientX, e.clientY);
      }
      return;
    }
    if (e.button === 2) {
      if (this.shouldPreventDefault()) {
        e.preventDefault();
      }
      if (!this.mouseBashHeld) {
        this.mouseBashHeld = true;
        this.mouseBashPressed = true;
      }
      this.updatePointerFromCoords(e.clientX, e.clientY);
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (this.disposed) return;
    if (e.button === 2 && this.mouseBashHeld) {
      this.mouseBashHeld = false;
      this.mouseBashReleased = true;
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.disposed) return;
    this.updatePointerFromCoords(e.clientX, e.clientY);
  }

  private updatePointerFromCoords(clientX: number, clientY: number): void {
    if (
      typeof HTMLElement !== 'undefined' &&
      this.targetElement instanceof HTMLElement
    ) {
      const rect = this.targetElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNdcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNdcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
        this.pointerActive = true;
        return;
      }
    }

    if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
      this.pointerNdcX = (clientX / window.innerWidth) * 2 - 1;
      this.pointerNdcY = -((clientY / window.innerHeight) * 2 - 1);
      this.pointerActive = true;
    }
  }

  private handleContextMenu(e: MouseEvent): void {
    if (this.disposed) return;
    if (this.shouldPreventDefault()) {
      e.preventDefault();
    }
  }

  public setVirtualKey(code: string, down: boolean): void {
    if (this.disposed) return;

    if (code === 'MouseLeft') {
      if (down) {
        this.mouseAttackPressed = true;
      }
      return;
    }

    if (code === 'MouseRight') {
      if (down && !this.mouseBashHeld) {
        this.mouseBashHeld = true;
        this.mouseBashPressed = true;
      } else if (!down && this.mouseBashHeld) {
        this.mouseBashHeld = false;
        this.mouseBashReleased = true;
      }
      return;
    }

    const wasDown = this.isDown(code);
    if (down) {
      this.virtualKeys.add(code);
      if (!wasDown) {
        this.justPressed.add(code);
      }
    } else {
      this.virtualKeys.delete(code);
      if (wasDown && !this.isDown(code)) {
        this.justReleased.add(code);
      }
    }
  }

  public sample(): InputState {
    const left = this.isDown('KeyA') || this.isDown('ArrowLeft');
    const right = this.isDown('KeyD') || this.isDown('ArrowRight');
    const up = this.isDown('KeyW') || this.isDown('ArrowUp');
    const down = this.isDown('KeyS') || this.isDown('ArrowDown');

    const spaceHeld = this.isDown('Space');
    const spacePressed = this.justPressed.has('Space');
    const jumpHeld = spaceHeld || up;
    const jumpPressed =
      spacePressed ||
      this.justPressed.has('KeyW') ||
      this.justPressed.has('ArrowUp');
    const jumpReleased =
      this.justReleased.has('Space') ||
      (!spaceHeld &&
        (this.justReleased.has('KeyW') || this.justReleased.has('ArrowUp')));

    const swapPressed =
      this.justPressed.has('Tab') || this.justPressed.has('KeyQ');
    const interactPressed = this.justPressed.has('KeyE');
    const interactHeld = this.isDown('KeyE');

    const shiftHeld =
      this.isDown('ShiftLeft') || this.isDown('ShiftRight');
    const shiftPressed =
      this.justPressed.has('ShiftLeft') || this.justPressed.has('ShiftRight');
    const shiftReleased =
      this.justReleased.has('ShiftLeft') || this.justReleased.has('ShiftRight');

    const bashHeld = shiftHeld || this.mouseBashHeld;
    const bashPressed = shiftPressed || this.mouseBashPressed;
    const bashReleased =
      !bashHeld && (shiftReleased || this.mouseBashReleased);

    const meowPressed =
      this.justPressed.has('KeyC') || this.justPressed.has('KeyK');
    const growlPressed =
      this.justPressed.has('KeyV') || this.justPressed.has('KeyL');
    const attackPressed =
      this.justPressed.has('KeyJ') ||
      this.justPressed.has('KeyX') ||
      this.mouseAttackPressed;
    const skipPressed =
      spacePressed ||
      this.justPressed.has('Escape') ||
      this.justPressed.has('Enter');

    const callPressed = this.justPressed.has('KeyF');
    const resetPressed = this.justPressed.has('KeyR');
    const pausePressed =
      this.justPressed.has('Escape') || this.justPressed.has('KeyP');

    return {
      left,
      right,
      up,
      down,
      jumpHeld,
      jumpPressed,
      jumpReleased,
      spacePressed,
      swapPressed,
      interactPressed,
      interactHeld,
      bashHeld,
      bashPressed,
      bashReleased,
      meowPressed,
      growlPressed,
      attackPressed,
      skipPressed,
      callPressed,
      resetPressed,
      pausePressed,
      pointerNdcX: this.pointerNdcX,
      pointerNdcY: this.pointerNdcY,
      pointerActive: this.pointerActive,
    };
  }

  public endFrame(): void {
    this.justPressed.clear();
    this.justReleased.clear();
    this.mouseBashPressed = false;
    this.mouseBashReleased = false;
    this.mouseAttackPressed = false;
  }

  public clearAll(): void {
    this.physicalKeys.clear();
    this.virtualKeys.clear();
    this.justPressed.clear();
    this.justReleased.clear();
    this.mouseBashHeld = false;
    this.mouseBashPressed = false;
    this.mouseBashReleased = false;
    this.mouseAttackPressed = false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAll();

    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownBound);
      window.removeEventListener('keyup', this.onKeyUpBound);
      window.removeEventListener('mousedown', this.onMouseDownBound);
      window.removeEventListener('mouseup', this.onMouseUpBound);
      window.removeEventListener('pointermove', this.onPointerMoveBound);
      window.removeEventListener('blur', this.onBlurBound);

      const contextTarget: EventTarget = this.targetElement ?? window;
      contextTarget.removeEventListener(
        'contextmenu',
        this.onContextMenuBound as EventListener,
      );
    }
  }
}
