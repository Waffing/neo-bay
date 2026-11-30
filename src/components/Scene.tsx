import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AtmosphereDriver } from './AtmosphereDriver'
import { Sky } from './Sky'
import { Environment } from './Environment'
import { Lighting } from './Lighting'
import { Ground } from './Ground'
import { River, Bridges, Water } from './River'
import { RiverReflection } from './RiverReflection'
import { City } from './City'
import { Vegetation } from './Vegetation'
import { StreetLights } from './StreetLights'
import { Furniture } from './Furniture'
import { Traffic } from './Traffic'
import { Particles } from './Particles'
import { CameraRig } from './CameraRig'
import { Effects } from './Effects'
import { StatsProbe } from './StatsProbe'
import { useUI } from '../store'

function Ready() {
  const frames = useRef(0)
  const setLoaded = useUI((s) => s.setLoaded)
  useFrame(() => {
    frames.current += 1
    if (frames.current === 2) setLoaded(true)
  })
  return null
}

export function Scene() {
  return (
    <>
      <AtmosphereDriver />
      <Sky />
      <Environment />
      <Lighting />
      <Ground />
      <River />
      <RiverReflection />
      <Water />
      <Bridges />
      <City />
      <Vegetation />
      <StreetLights />
      <Furniture />
      <Traffic />
      <Particles />
      <CameraRig />
      <Effects />
      <StatsProbe />
      <Ready />
    </>
  )
}
