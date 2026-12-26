import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { KeyringModel, Mesh as MeshData } from "./geometry";
import type { KeyringColours } from "./params";

const VIEWS = {
  angled: new Vector3(-0.35, -1, 1.15),
  // Dead overhead would leave the camera's "up" undefined.
  top: new Vector3(0, -0.001, 1),
};
export type ViewName = keyof typeof VIEWS;

/** Smooths rounded walls while keeping the edges of the faces crisp. */
const CREASE_ANGLE = Math.PI / 6;
const GRID_SIZE_MM = 400;

export class KeyringViewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 1, 5000);
  private readonly controls: OrbitControls;
  private readonly keyring = new Group();
  private readonly base = createPart();
  private readonly text = createPart();
  private readonly sun = new DirectionalLight(0xffffff, 2.4);
  private readonly resizeObserver: ResizeObserver;
  private size = new Vector3(100, 30, 4);
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const grid = new GridHelper(
      GRID_SIZE_MM,
      GRID_SIZE_MM / 10,
      0x8d9696,
      0xc3caca,
    );
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.05;
    const floor = new Mesh(
      new PlaneGeometry(GRID_SIZE_MM, GRID_SIZE_MM),
      new ShadowMaterial({ opacity: 0.2 }),
    );
    floor.receiveShadow = true;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.05;
    this.keyring.add(this.base, this.text);
    this.scene.add(
      grid,
      floor,
      this.keyring,
      this.sun,
      new HemisphereLight(0xffffff, 0xb9c2c2, 1.9),
    );

    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.addEventListener("change", this.requestRender);
    this.setView("angled");

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement!);
  }

  setModel(model: KeyringModel | undefined): void {
    this.keyring.visible = model !== undefined;
    if (model) {
      replaceGeometry(this.base, model.base);
      replaceGeometry(this.text, model.text);
      const size = new Vector3(...model.size);
      const resized = size.distanceTo(this.size) > 0.01;
      this.size = size;
      if (resized) this.fit(this.direction());
    }
    this.requestRender();
  }

  setColours(colours: KeyringColours): void {
    this.base.material.color = new Color(colours.base);
    this.text.material.color = new Color(colours.text);
    this.requestRender();
  }

  setView(name: ViewName): void {
    this.fit(VIEWS[name].clone().normalize());
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    this.renderer.dispose();
  }

  private direction(): Vector3 {
    return this.camera.position.clone().sub(this.controls.target).normalize();
  }

  /** Looks at the keyring from `direction`, just far enough to see it all. */
  private fit(direction: Vector3): void {
    this.controls.target.set(0, 0, this.size.z / 2);
    this.camera.position.copy(this.controls.target).add(direction);
    this.camera.lookAt(this.controls.target);
    this.camera.updateMatrixWorld();

    const slopeY = Math.tan((this.camera.fov * Math.PI) / 360);
    const slopeX = slopeY * this.camera.aspect;
    const toCamera = this.camera.quaternion.clone().invert();
    let distance = 0;
    for (const x of [-0.5, 0.5]) {
      for (const y of [-0.5, 0.5]) {
        for (const z of [-0.5, 0.5]) {
          const corner = new Vector3(x, y, z)
            .multiply(this.size)
            .applyQuaternion(toCamera);
          distance = Math.max(
            distance,
            corner.z + Math.abs(corner.x) / slopeX,
            corner.z + Math.abs(corner.y) / slopeY,
          );
        }
      }
    }
    this.camera.position
      .copy(this.controls.target)
      .addScaledVector(direction, distance * 1.15);
    this.controls.update();
    this.lightKeyring();
    this.requestRender();
  }

  private lightKeyring(): void {
    const reach = this.size.length();
    this.sun.position.set(-0.5, 0.6, 1.3).multiplyScalar(reach);
    const { camera } = this.sun.shadow;
    camera.left = camera.bottom = -reach * 0.7;
    camera.right = camera.top = reach * 0.7;
    camera.near = reach * 0.1;
    camera.far = reach * 4;
    camera.updateProjectionMatrix();
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas.parentElement!;
    if (!clientWidth || !clientHeight) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.fit(this.direction());
  }

  private readonly requestRender = (): void => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() =>
      this.renderer.render(this.scene, this.camera),
    );
  };
}

function createPart(): Mesh<BufferGeometry, MeshStandardMaterial> {
  const part = new Mesh(
    new BufferGeometry(),
    new MeshStandardMaterial({ roughness: 0.6 }),
  );
  part.castShadow = true;
  part.receiveShadow = true;
  return part;
}

function replaceGeometry(part: Mesh<BufferGeometry>, mesh: MeshData): void {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
  geometry.setIndex(new BufferAttribute(mesh.triangles, 1));
  part.geometry.dispose();
  part.geometry = toCreasedNormals(geometry, CREASE_ANGLE);
}
