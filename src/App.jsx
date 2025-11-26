import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import OrganicSphere from './OrganicSphere'

function App() {
    return (
        <div style={{ width: '100vw', height: '100vh', background: '#ffffff' }}>
            <Canvas camera={{ position: [0, 0, 3] }}>
                <OrbitControls />
                <Environment preset="warehouse" />
                <OrganicSphere />
            </Canvas>
        </div>
    )
}

export default App
