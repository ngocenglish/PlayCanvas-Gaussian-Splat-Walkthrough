/**
 * TouchControls - Improved Mobile touch input handler for PlayCanvas FPS
 */

interface TouchControlsOptions {
  joystickRadius?: number;
  joystickDeadzone?: number;
  lookSensitivity?: number;
}

interface JoystickOutput {
  x: number;
  y: number;
}

interface Point {
  x: number;
  y: number;
}

interface TouchData {
  type: 'jump' | 'joystick' | 'look';
  x: number;
  y: number;
}

interface TouchControlsElements {
  joystickContainer?: HTMLDivElement;
  joystickBase?: HTMLDivElement;
  joystickThumb?: HTMLDivElement;
  jumpButton?: HTMLButtonElement;
  lookZone?: HTMLDivElement;
}

export class TouchControls {
  canvas: HTMLCanvasElement;
  joystickRadius: number;
  joystickDeadzone: number;
  lookSensitivity: number;

  joystickActive: boolean = false;
  joystickTouchId: number | null = null;
  joystickStart: Point = { x: 0, y: 0 };
  joystickCurrent: Point = { x: 0, y: 0 };
  joystickOutput: JoystickOutput = { x: 0, y: 0 };

  lookTouchId: number | null = null;
  lookLastPos: Point = { x: 0, y: 0 };
  lookDelta: JoystickOutput = { x: 0, y: 0 };
  lookActive: boolean = false;

  jumpPressed: boolean = false;
  sprintPressed: boolean = false;

  touches: Map<number, TouchData> = new Map();

  joystickContainer: HTMLDivElement | null = null;
  joystickThumb: HTMLDivElement | null = null;
  joystickBase: HTMLDivElement | null = null;
  jumpButton: HTMLButtonElement | null = null;

  onJoystickMove: ((output: JoystickOutput) => void) | null = null;
  onLook: ((delta: JoystickOutput) => void) | null = null;
  onJump: ((pressed: boolean) => void) | null = null;
  onSprint: ((pressed: boolean) => void) | null = null;

  isMobile: boolean;
  elements: TouchControlsElements = {};

  constructor(canvas: HTMLCanvasElement, options: TouchControlsOptions = {}) {
    this.canvas = canvas;
    this.joystickRadius = options.joystickRadius || 70;
    this.joystickDeadzone = options.joystickDeadzone || 0.15;
    this.lookSensitivity = options.lookSensitivity || 0.4;

    this.isMobile = this.detectMobile();
  }

  detectMobile(): boolean {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
  }

  async requestLandscape(): Promise<void> {
    if (!this.isMobile) return;
    
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
        console.log('[TouchControls] Screen locked to landscape');
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        console.log('[TouchControls] Entered fullscreen');
      }
    } catch (e) {
      console.log('[TouchControls] Could not lock orientation:', e);
    }
  }

  createUI(): void {
    this.joystickContainer = document.createElement('div');
    this.joystickContainer.className = 'touch-joystick-container';
    this.joystickContainer.style.cssText = `
      position: fixed;
      pointer-events: none;
      z-index: 1000;
      display: none;
    `;

    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'touch-joystick-base';
    this.joystickBase.style.cssText = `
      position: fixed;
      bottom: 40px;
      left: 40px;
      width: 140px;
      height: 140px;
      background: rgba(0, 0, 0, 0.3);
      border: 3px solid rgba(0, 212, 255, 0.4);
      border-radius: 50%;
      touch-action: none;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
    `;

    this.joystickThumb = document.createElement('div');
    this.joystickThumb.className = 'touch-joystick-thumb';
    this.joystickThumb.style.cssText = `
      position: absolute;
      width: 60px;
      height: 60px;
      background: radial-gradient(circle, rgba(0, 212, 255, 0.9) 0%, rgba(0, 150, 200, 0.7) 100%);
      border: 3px solid rgba(0, 212, 255, 1);
      border-radius: 50%;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      box-shadow: 
        0 0 20px rgba(0, 212, 255, 0.6),
        inset 0 0 15px rgba(255, 255, 255, 0.3);
    `;

    this.joystickBase.appendChild(this.joystickThumb);
    this.joystickContainer.appendChild(this.joystickBase);

    this.jumpButton = document.createElement('button');
    this.jumpButton.className = 'touch-action-btn touch-jump-btn';
    this.jumpButton.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 19V5M5 12l7-7 7 7"/>
      </svg>
    `;
    this.jumpButton.style.cssText = `
      position: fixed;
      bottom: 40px;
      right: 40px;
      width: 80px;
      height: 80px;
      background: rgba(123, 44, 191, 0.6);
      border: 3px solid rgba(123, 44, 191, 1);
      border-radius: 50%;
      color: white;
      touch-action: none;
      z-index: 1000;
      display: none;
      user-select: none;
      -webkit-user-select: none;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      box-shadow: 0 4px 20px rgba(123, 44, 191, 0.4);
    `;

    const lookZone = document.createElement('div');
    lookZone.className = 'touch-look-zone';
    lookZone.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      width: 50%;
      height: 100%;
      pointer-events: auto;
      touch-action: none;
      z-index: 998;
      display: none;
    `;

    document.body.appendChild(this.joystickContainer);
    document.body.appendChild(this.joystickBase);
    document.body.appendChild(this.jumpButton);
    document.body.appendChild(lookZone);

    this.elements.joystickContainer = this.joystickContainer;
    this.elements.joystickBase = this.joystickBase;
    this.elements.joystickThumb = this.joystickThumb;
    this.elements.jumpButton = this.jumpButton;
    this.elements.lookZone = lookZone;

    this.setupEventListeners();
  }

  setupEventListeners(): void {
    document.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
    document.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
    document.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    document.addEventListener('touchcancel', (e) => this.onTouchEnd(e), { passive: false });
  }

  onTouchStart(e: TouchEvent): void {
    e.preventDefault();
    
    for (const touch of Array.from(e.changedTouches)) {
      const x = touch.clientX;
      const y = touch.clientY;
      const jumpRect = this.jumpButton?.getBoundingClientRect();

      if (jumpRect && this.isInsideRect(x, y, jumpRect)) {
        this.touches.set(touch.identifier, { type: 'jump', x, y });
        this.onJumpStart();
        continue;
      }

      if (x < window.innerWidth * 0.4 && this.joystickTouchId === null) {
        this.touches.set(touch.identifier, { type: 'joystick', x, y });
        this.startJoystick(touch);
        continue;
      }

      if (this.lookTouchId === null) {
        this.touches.set(touch.identifier, { type: 'look', x, y });
        this.startLook(touch);
      }
    }
  }

  onTouchMove(e: TouchEvent): void {
    e.preventDefault();

    for (const touch of Array.from(e.changedTouches)) {
      const touchData = this.touches.get(touch.identifier);
      if (!touchData) continue;

      if (touchData.type === 'joystick' && touch.identifier === this.joystickTouchId) {
        this.updateJoystick(touch);
      } else if (touchData.type === 'look' && touch.identifier === this.lookTouchId) {
        this.updateLook(touch);
      }
    }
  }

  onTouchEnd(e: TouchEvent): void {
    e.preventDefault();

    for (const touch of Array.from(e.changedTouches)) {
      const touchData = this.touches.get(touch.identifier);
      if (!touchData) continue;

      if (touchData.type === 'jump') {
        this.onJumpEnd();
      } else if (touchData.type === 'joystick' && touch.identifier === this.joystickTouchId) {
        this.endJoystick();
      } else if (touchData.type === 'look' && touch.identifier === this.lookTouchId) {
        this.endLook();
      }

      this.touches.delete(touch.identifier);
    }
  }

  isInsideRect(x: number, y: number, rect: DOMRect): boolean {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  startJoystick(touch: Touch): void {
    this.joystickActive = true;
    this.joystickTouchId = touch.identifier;
    
    if (this.joystickBase) {
      this.joystickBase.style.left = `${touch.clientX - 70}px`;
      this.joystickBase.style.bottom = 'auto';
      this.joystickBase.style.top = `${touch.clientY - 70}px`;
    }
    
    this.joystickStart = { x: touch.clientX, y: touch.clientY };
    this.joystickCurrent = { x: touch.clientX, y: touch.clientY };
    
    this.updateJoystickVisual();
  }

  updateJoystick(touch: Touch): void {
    this.joystickCurrent = { x: touch.clientX, y: touch.clientY };
    this.updateJoystickVisual();
    this.calculateJoystickOutput();
  }

  endJoystick(): void {
    this.joystickActive = false;
    this.joystickTouchId = null;
    this.joystickOutput = { x: 0, y: 0 };
    
    if (this.joystickThumb) {
      this.joystickThumb.style.transform = 'translate(-50%, -50%)';
    }
    
    this.onJoystickMove?.({ x: 0, y: 0 });
  }

  updateJoystickVisual(): void {
    if (!this.joystickThumb) return;

    const dx = this.joystickCurrent.x - this.joystickStart.x;
    const dy = this.joystickCurrent.y - this.joystickStart.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDistance = this.joystickRadius;

    let clampedX = dx;
    let clampedY = dy;
    if (distance > maxDistance) {
      clampedX = (dx / distance) * maxDistance;
      clampedY = (dy / distance) * maxDistance;
    }

    this.joystickThumb.style.transform = `translate(calc(-50% + ${clampedX}px), calc(-50% + ${clampedY}px))`;
  }

  calculateJoystickOutput(): void {
    const dx = this.joystickCurrent.x - this.joystickStart.x;
    const dy = this.joystickCurrent.y - this.joystickStart.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const maxDistance = this.joystickRadius;

    let normalizedX = dx / maxDistance;
    let normalizedY = dy / maxDistance;

    const magnitude = Math.sqrt(normalizedX * normalizedX + normalizedY * normalizedY);
    if (magnitude > 1) {
      normalizedX /= magnitude;
      normalizedY /= magnitude;
    }

    if (Math.abs(normalizedX) < this.joystickDeadzone) normalizedX = 0;
    if (Math.abs(normalizedY) < this.joystickDeadzone) normalizedY = 0;

    this.joystickOutput = { x: normalizedX, y: normalizedY };

    this.onJoystickMove?.(this.joystickOutput);
  }

  startLook(touch: Touch): void {
    this.lookActive = true;
    this.lookTouchId = touch.identifier;
    this.lookLastPos = { x: touch.clientX, y: touch.clientY };
    this.lookDelta = { x: 0, y: 0 };
  }

  updateLook(touch: Touch): void {
    const dx = touch.clientX - this.lookLastPos.x;
    const dy = touch.clientY - this.lookLastPos.y;

    this.lookDelta = {
      x: dx * this.lookSensitivity,
      y: dy * this.lookSensitivity
    };

    this.lookLastPos = { x: touch.clientX, y: touch.clientY };

    this.onLook?.(this.lookDelta);
  }

  endLook(): void {
    this.lookActive = false;
    this.lookTouchId = null;
    this.lookDelta = { x: 0, y: 0 };
  }

  onJumpStart(): void {
    this.jumpPressed = true;
    if (this.jumpButton) {
      this.jumpButton.style.transform = 'scale(0.9)';
      this.jumpButton.style.background = 'rgba(123, 44, 191, 0.9)';
    }
    
    this.onJump?.(true);
  }

  onJumpEnd(): void {
    this.jumpPressed = false;
    if (this.jumpButton) {
      this.jumpButton.style.transform = 'scale(1)';
      this.jumpButton.style.background = 'rgba(123, 44, 191, 0.6)';
    }
    
    this.onJump?.(false);
  }

  show(): void {
    if (this.isMobile) {
      if (this.joystickBase) this.joystickBase.style.display = 'block';
      if (this.jumpButton) {
        this.jumpButton.style.display = 'flex';
        this.jumpButton.style.alignItems = 'center';
        this.jumpButton.style.justifyContent = 'center';
      }
      if (this.elements.lookZone) this.elements.lookZone.style.display = 'block';
    }
  }

  hide(): void {
    if (this.joystickBase) this.joystickBase.style.display = 'none';
    if (this.jumpButton) this.jumpButton.style.display = 'none';
    if (this.elements.lookZone) this.elements.lookZone.style.display = 'none';
  }

  destroy(): void {
    if (this.joystickContainer) this.joystickContainer.remove();
    if (this.joystickBase) this.joystickBase.remove();
    if (this.jumpButton) this.jumpButton.remove();
    if (this.elements.lookZone) this.elements.lookZone.remove();
    
    document.removeEventListener('touchstart', this.onTouchStart);
    document.removeEventListener('touchmove', this.onTouchMove);
    document.removeEventListener('touchend', this.onTouchEnd);
    document.removeEventListener('touchcancel', this.onTouchEnd);
  }
}
