import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export class GameRenderer {
  public backend: 'WebGPU' | 'WebGL2' = 'WebGL2';
  public readonly renderer: THREE.WebGPURenderer;

  private renderPipeline: THREE.RenderPipeline | null = null;
  private initialized = false;
  private pipelineFailed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }

  public async init(scene: THREE.Scene, camera: THREE.PerspectiveCamera): Promise<void> {
    await this.renderer.init();
    this.initialized = true;

    const backendObj = this.renderer.backend as { isWebGPUBackend?: boolean } | null;
    this.backend = backendObj?.isWebGPUBackend ? 'WebGPU' : 'WebGL2';

    try {
      const pipeline = new THREE.RenderPipeline(this.renderer);
      const scenePass = pass(scene, camera);
      const scenePassColor = scenePass.getTextureNode('output');
      const bloomPass = bloom(scenePassColor, 0.48, 0.5, 0.78);
      pipeline.outputNode = scenePassColor.add(bloomPass);
      this.renderPipeline = pipeline;
      this.pipelineFailed = false;
    } catch (err) {
      console.warn('[GameRenderer] RenderPipeline bloom initialization failed, falling back to direct render:', err);
      this.renderPipeline = null;
      this.pipelineFailed = true;
    }
  }

  public resize(width: number, height: number): void {
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(safeW, safeH, false);
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (!this.initialized) return;

    if (this.renderPipeline && !this.pipelineFailed) {
      try {
        this.renderPipeline.render();
        return;
      } catch (err) {
        console.warn('[GameRenderer] RenderPipeline render error, falling back to direct render:', err);
        this.pipelineFailed = true;
        try {
          this.renderPipeline.dispose();
        } catch {
          // Ignore disposal errors on failed pipeline
        }
        this.renderPipeline = null;
      }
    }

    this.renderer.render(scene, camera);
  }

  public dispose(): void {
    if (this.renderPipeline) {
      try {
        this.renderPipeline.dispose();
      } catch {
        // Ignore pipeline dispose errors
      }
      this.renderPipeline = null;
    }
    this.initialized = false;
    void this.renderer.dispose();
  }
}
