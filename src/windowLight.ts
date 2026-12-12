import * as THREE from "three";

/**
 * A tilted window, two edge strips and a dark flag. The room stays still
 * while the watch turns. One shared radiance map lights all the metals,
 * including the blued hands under the crystal.
 */
export function createWindowLight(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const wall = new THREE.BoxGeometry(4, 4, 4);
  const paint = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    toneMapped: false,
    vertexShader: `
      varying vec3 world;
      void main() {
        world = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      float panel(float x, float width, float feather) {
        return 1.0 - smoothstep(width - feather, width + feather, abs(x));
      }
      void main() {
        vec3 d = normalize(world);
        float x = d.x - 0.48 * d.y;
        float y = d.y + 0.30 * d.x;
        float front = smoothstep(.15,.74,d.z);
        float back = smoothstep(.25,.85,-d.z);
        vec3 light = mix(vec3(.018,.026,.036), vec3(.12,.16,.21), .5 + .5*d.y);
        // White silk with a soft falloff into black cloth.
        light += vec3(1.32,1.37,1.44) * front * panel(x+.38,.36,.18) * panel(y,.57,.32);
        light += vec3(3.6,3.18,2.46) * front * panel(x+.38,.066,.045);
        light += vec3(1.1,1.25,1.45) * front * panel(x-.24,.17,.08);
        light += vec3(1.4,1.28,1.1) * back * panel(y-.24,.37,.27);
        light += vec3(1.3,1.5,2.) * back * panel(x+.16,.115,.08);
        light += vec3(3.6,4.1,4.5) * panel(d.y-.88,.11,.05);
        light += vec3(3.4,2.98,2.45) * panel(d.y+.81,.035,.028);
        light += vec3(3.5,3.6,3.7) * panel(d.z-.36,.052,.035) * smoothstep(.42,.76,abs(d.x));
        gl_FragColor = vec4(.24 * light,1.);
      }`,
  });
  room.add(new THREE.Mesh(wall, paint));
  const generator = new THREE.PMREMGenerator(renderer);
  const radiance = generator.fromScene(room, 0, 0.1, 10, { size: 128 });
  generator.dispose();
  wall.dispose();
  paint.dispose();
  radiance.texture.name = "studio:window-light";

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d")!;
  const wash = context.createRadialGradient(188, 153, 5, 205, 194, 419);
  wash.addColorStop(0, "#39404a");
  wash.addColorStop(0.56, "#20272e");
  wash.addColorStop(1, "#0e1319");
  context.fillStyle = wash;
  context.fillRect(0, 0, 512, 512);
  const backdrop = new THREE.CanvasTexture(canvas);
  backdrop.colorSpace = THREE.SRGBColorSpace;
  backdrop.name = "studio:slate";
  return { radiance: radiance.texture, backdrop };
}
