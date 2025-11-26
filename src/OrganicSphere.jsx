import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useControls } from 'leva'
import { useEnvironment } from '@react-three/drei'

// Simplex 3D Noise function (standard GLSL implementation)
const noiseGLSL = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

  // First corner
  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 = v - i + dot(i, C.xxx) ;

  // Other corners
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );

  //   x0 = x0 - 0.0 + 0.0 * C.xxx;
  //   x1 = x0 - i1  + 1.0 * C.xxx;
  //   x2 = x0 - i2  + 2.0 * C.xxx;
  //   x3 = x0 - 1.0 + 3.0 * C.xxx;
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
  vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y

  // Permutations
  i = mod289(i);
  vec4 p = permute( permute( permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

  // Gradients: 7x7 points over a square, mapped onto an octahedron.
  // The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)
  float n_ = 0.142857142857; // 1.0/7.0
  vec3  ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)

  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );

  //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;
  //vec4 s1 = vec4(lessThan(b1,0.0))*2.0 - 1.0;
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);

  //Normalise gradients
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  // Mix final noise value
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),
                                dot(p2,x2), dot(p3,x3) ) );
}
`

const OrganicSphere = () => {
  const meshRef = useRef()
  const envMap = useEnvironment({ preset: 'warehouse' })

  const { speed, displacementStrength, color, ior, chromaticAberration } = useControls({
    speed: { value: 0.2, min: 0, max: 2 },
    displacementStrength: { value: 0.5, min: 0, max: 2 },
    color: '#ffffff',
    ior: { value: 1.2, min: 1.0, max: 2.333 },
    chromaticAberration: { value: 0.15, min: 0, max: 1 }
  })

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uEnvMap: { value: envMap },
      uDisplacementStrength: { value: displacementStrength },
      uIor: { value: ior },
      uChromaticAberration: { value: chromaticAberration }
    }),
    [envMap]
  )

  useFrame((state) => {
    const { clock } = state
    if (meshRef.current) {
      meshRef.current.material.uniforms.uTime.value = clock.getElapsedTime() * speed
      meshRef.current.material.uniforms.uColor.value.set(color)
      meshRef.current.material.uniforms.uDisplacementStrength.value = displacementStrength
      meshRef.current.material.uniforms.uIor.value = ior
      meshRef.current.material.uniforms.uChromaticAberration.value = chromaticAberration
    }
  })

  const vertexShader = `
    ${noiseGLSL}
    
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;
    varying vec3 vWorldNormal;

    uniform float uTime;
    uniform float uDisplacementStrength;

    void main() {
      vUv = uv;
      vec3 pos = position;
      
      // Displacement
      float noiseVal = snoise(vec3(pos * 1.5 + uTime));
      vec3 newPos = pos + normal * noiseVal * uDisplacementStrength;
      
      // Recompute normal (finite difference approximation)
      float epsilon = 0.001;
      vec3 p1 = pos + vec3(epsilon, 0.0, 0.0);
      vec3 p2 = pos + vec3(0.0, epsilon, 0.0);
      vec3 p3 = pos + vec3(0.0, 0.0, epsilon);
      
      float n1 = snoise(vec3(p1 * 1.5 + uTime));
      float n2 = snoise(vec3(p2 * 1.5 + uTime));
      float n3 = snoise(vec3(p3 * 1.5 + uTime));
      
      // Gradient of noise
      vec3 grad = vec3(n1 - noiseVal, n2 - noiseVal, n3 - noiseVal) / epsilon;
      
      // Adjust normal based on gradient (simplified)
      vec3 perturbedNormal = normalize(normal - grad * uDisplacementStrength * 0.5);
      
      vNormal = normalize(normalMatrix * perturbedNormal); 
      vPosition = newPos;
      
      vec4 worldPosition = modelMatrix * vec4(newPos, 1.0);
      vWorldNormal = normalize(mat3(modelMatrix) * perturbedNormal);
      vViewPosition = worldPosition.xyz;

      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `

  const fragmentShader = `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldNormal;
    varying vec3 vViewPosition;

    uniform vec3 uColor;
    uniform sampler2D uEnvMap;
    uniform float uIor;
    uniform float uChromaticAberration;

    void main() {
      vec3 viewVector = normalize(cameraPosition - vViewPosition);
      vec3 normal = normalize(vWorldNormal);
      
      // Fresnel
      float fresnel = pow(1.0 - dot(viewVector, normal), 3.0);
      
      // Refraction with Chromatic Aberration
      // We need to sample the environment map. 
      // Since uEnvMap is an equirectangular texture, we need to convert direction to UV.
      
      vec3 refractDirR = refract(-viewVector, normal, 1.0 / (uIor + uChromaticAberration));
      vec3 refractDirG = refract(-viewVector, normal, 1.0 / uIor);
      vec3 refractDirB = refract(-viewVector, normal, 1.0 / (uIor - uChromaticAberration));
      
      // Equirectangular mapping function
      vec2 sampleUV_R = vec2(atan(refractDirR.z, refractDirR.x), asin(refractDirR.y));
      sampleUV_R *= vec2(0.1591, 0.3183); // inv(2*PI), inv(PI)
      sampleUV_R += 0.5;
      
      vec2 sampleUV_G = vec2(atan(refractDirG.z, refractDirG.x), asin(refractDirG.y));
      sampleUV_G *= vec2(0.1591, 0.3183);
      sampleUV_G += 0.5;
      
      vec2 sampleUV_B = vec2(atan(refractDirB.z, refractDirB.x), asin(refractDirB.y));
      sampleUV_B *= vec2(0.1591, 0.3183);
      sampleUV_B += 0.5;
      
      float r = texture2D(uEnvMap, sampleUV_R).r;
      float g = texture2D(uEnvMap, sampleUV_G).g;
      float b = texture2D(uEnvMap, sampleUV_B).b;
      
      vec3 refractionColor = vec3(r, g, b);
      
      // Reflection
      vec3 reflectDir = reflect(-viewVector, normal);
      vec2 reflectUV = vec2(atan(reflectDir.z, reflectDir.x), asin(reflectDir.y));
      reflectUV *= vec2(0.1591, 0.3183);
      reflectUV += 0.5;
      vec3 reflectionColor = texture2D(uEnvMap, reflectUV).rgb;
      
      // Mix refraction and reflection based on Fresnel
      vec3 finalColor = mix(refractionColor, reflectionColor, fresnel);
      
      // Tint
      finalColor *= uColor;
      
      gl_FragColor = vec4(finalColor, 1.0);
      
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 256, 256]} />
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

export default OrganicSphere
