import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { sceneRefs } from '../lib/assets'
import { skyMaterial, skyUniforms } from '../lib/skyMaterial'

/** Giant gradient sky dome. The shader itself handles sun, clouds and stars. */
export function Sky() {
  useEffect(() => {
    sceneRefs.skyUniforms = skyUniforms
    return () => {
      if (sceneRefs.skyUniforms === skyUniforms) sceneRefs.skyUniforms = null
    }
  }, [])

  useFrame((_, delta) => {
    skyUniforms.uTime.value += Math.min(delta, 0.1)
  })

  return (
    <mesh material={skyMaterial} frustumCulled={false} renderOrder={-1000}>
      <sphereGeometry args={[6000, 48, 24]} />
    </mesh>
  )
}
