import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// One depth resolve drives small-scale contact occlusion and the far-field lens.
export function photographicLens(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 2,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const size = new T.Vector2()
  const uniforms = {
    highQuality: { value: true },
    frame: { value: target.texture },
    world: { value: camera.matrixWorld },
    perspective: { value: camera.projectionMatrixInverse },
    depthMap: { value: target.depthTexture },
    pixel: { value: new T.Vector2() },
    planes: { value: new T.Vector2(camera.near, camera.far) },
    focusDistance: { value: 1 },
  }
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
      varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
      fragmentShader: `
      varying vec2 tex;
      uniform vec2 pixel,planes;
      uniform float focusDistance;
      uniform bool highQuality;
      uniform mat4 world,perspective;
      // Wide indirect shadows at the base of the panelling and in the
      // corners complement the small shadow map around the moving toy.
      vec3 bounce(vec3 p) {
        vec2 walls=vec2(3.34-abs(p.x),3.19-abs(p.z-.17));
        float inside=min(walls.x,walls.y);
        float ground=1.-smoothstep(0.,.62,p.y);
        float corners=1.-.41*(1.-smoothstep(.0,1.49,inside))*(.39+.61*ground);
        float cool=1.-smoothstep(-2.94,-.71,p.z);
        float lamp=length(p-vec3(-2.26,1.07,.49));
        vec3 indirect=vec3(.956,.951,.973)+cool*vec3(.023,.09,.165);
        indirect+=vec3(.34,.18,.09)*(1.-smoothstep(.32,1.18,lamp));
        return corners*indirect;
      }
      uniform sampler2D frame,depthMap;
      float zAt(vec2 coord){
        float z=texture2D(depthMap,coord).r;
        return (planes.x*planes.y)/(planes.y-z*(planes.y-planes.x));
      }
      void main(){
        if(!highQuality){
          gl_FragColor=texture2D(frame,tex);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        float depth=zAt(tex);
        vec2 slope=vec2(dFdx(depth),dFdy(depth));
        slope=clamp(slope,vec2(-depth*.002),vec2(depth*.002));
        float ao=0.;
        float spread=min(36.,.029/(pixel.y*depth));
        vec3 rayWorld=(perspective*vec4(tex*2.-1.,1.,1.)).xyz;
        vec3 point=(world*vec4(rayWorld*depth,1.)).xyz;
        float blur=6.4*smoothstep(focusDistance+.18,focusDistance+1.85,depth);
        vec3 base=texture2D(frame,tex).rgb;
        vec3 color=base;
        vec3 halo=vec3(0.);
        vec2 ray=vec2(.61,.7924);
        for(int i=0;i<16;i++){
          float t=(float(i)+.7)/16.;
          ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
          vec2 offset=ray*(1.+t*t*spread);
          float other=zAt(tex+offset*pixel);
          float dz=depth-other+dot(slope,offset);
          float scale=depth*pixel.y*length(offset);
          ao+=smoothstep(.18,1.45,(dz-.004)/scale)*(1.-smoothstep(.014,.063,abs(depth-other)));
          color+=texture2D(frame,tex+ray*sqrt(t)*max(.51,blur)*pixel).rgb;
          vec3 luminous=texture2D(frame,tex+ray*t*14.*pixel).rgb;
          halo+=clamp(luminous-.96,0.,3.)*(1.-t);
        }
        color/=17.;
        color*=exp(-ao*.083)*bounce(point);
        float luma=dot(color,vec3(.2126,.7152,.0722));
        color=mix(vec3(luma),color,.905);
        color*=vec3(1.105,1.044,1.);
        color+=halo*.035;
        color+=vec3(.009,.0045,.004)*(1.-smoothstep(.02,.22,luma));
        vec2 field=tex-.5;
        color*=1.064-.65*dot(field,field);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    }),
  )
  renderer.info.autoReset = false
  return (scene: T.Scene, high: boolean, distance: number) => {
    renderer.info.reset()
    // Keep the same linear output for all scene materials on both
    // settings, so changing quality only switches the final lens pass.
    if (uniforms.highQuality.value !== high) {
      target.dispose()
      target.samples = high ? 2 : 0
      uniforms.highQuality.value = high
    }
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x, size.y)
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    uniforms.focusDistance.value = distance
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
}
