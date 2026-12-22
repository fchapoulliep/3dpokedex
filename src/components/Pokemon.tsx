/**
 * Importing React, the Loader component, the PokemonType component, and the Link component.
 */
import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import pokemonList from "../data/pokemons.json";
import { keepModel, releaseFromGpu } from "../lib/modelCache";
import Loader from "./Loader";
import ModelErrorBoundary from "./ModelErrorBoundary";
import Onboarding from "./Onboarding";
import * as THREE from "three";
import "../css/pokemon.css";
import PokemonType from "./PokemonType";
import { Link } from "react-router-dom";

/**
 * Interface for the PokemonProps type, which includes the Pokémon ID.
 */
interface PokemonProps {
  pokemonId: string;
}

/**
 * Interface for the PokemonModelProps type, which includes the model path and Pokémon ID.
 */
interface PokemonModelProps {
  modelPath: string;
  id: number;
  verticalOffsetRatio: number;
  /** Comes forward from far behind its place, rather than showing up in place. */
  comesForward: boolean;
  /** Called once the model is drawn and its framing has settled. */
  onReady: () => void;
}

const POKEMON_CAMERA_DISTANCE: Record<number, number> = {
  6: 3,
  16: 4,
  17: 4,
  22: 3,
  23: 1.5,
  24: 3,
  26: 2.5,
  38: 3,
  95: 3,
  138: 6,
  148: 3,
};

const DEFAULT_CAMERA_DISTANCE = 5;

const POKEMON_VERTICAL_OFFSET: Record<number, number> = {
  6: 1.5,
  15: 2.4,
  22: 1.2,
  23: 1.2,
  26: 1.1,
  38: 1.2,
};

const DEFAULT_VERTICAL_OFFSET = 2;

/** How long the model takes to come forward to its place, in seconds. */
const ENTRANCE_S = 0.5;

/**
 * How far behind its place the model starts, in camera distances: the camera
 * distance changes from one Pokémon to another, and four more of them put the
 * model five times further away, so that it first shows at a fifth of its size.
 */
const ENTRANCE_DEPTH = 4;

/**
 * Component that renders a 3D model of a Pokémon using the provided model path and Pokémon ID.
 * It handles loading the model, playing idle animations, and centering/scaling the model.
 *
 * @component
 * @param {PokemonModelProps} props - The properties for the PokemonModel component.
 * @param {string} props.modelPath - The path to the 3D model file.
 * @param {number} props.id - The ID of the Pokémon.
 * @returns {JSX.Element} The rendered 3D model of the Pokémon.
 */
const PokemonModel: React.FC<PokemonModelProps> = ({
  modelPath,
  id,
  verticalOffsetRatio,
  comesForward,
  onReady,
}) => {
  const { scene, animations } = useGLTF(modelPath);
  // One mixer per model: created on every render, it restarted the animation
  // each time the page changed state (loader, description), hence the jolts
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const frames = useRef(0);
  const group = useRef<THREE.Group>(null);
  const entrance = useRef<{ from: THREE.Vector3; elapsed: number } | null>(null);

  useEffect(() => {
    if (animations.length > 0) {
      const idleAnimation = animations.find(
        (clip) =>
          clip.name.toLowerCase().includes("idle") ||
          clip.name.toLowerCase().includes("wait") ||
          clip.name === "0",
      );
      const action = mixer.clipAction(idleAnimation || animations[0]);
      action.play();
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
    };
  }, [animations, mixer, scene]);

  useEffect(() => () => releaseFromGpu(scene), [scene]);

  useFrame(({ camera }, delta) => {
    mixer.update(delta);
    // A few frames let the framing settle (centering, scale, camera fit): only
    // then is the model shown, coming forward from far behind its place.
    frames.current += 1;
    if (frames.current === 5) {
      if (comesForward) {
        // Along the line of sight: the controls orbit the origin, so the
        // camera's position runs from there to the camera and measures its
        // distance. The far-away model then stands right behind the loader.
        const from = camera.position.clone().multiplyScalar(-ENTRANCE_DEPTH);
        entrance.current = { from, elapsed: 0 };
      }
      onReady();
    }

    const move = entrance.current;
    if (move && group.current) {
      // A long first frame (shader compilation) must not skip half the move
      move.elapsed = Math.min(move.elapsed + Math.min(delta, 1 / 30), ENTRANCE_S);
      const progress = move.elapsed / ENTRANCE_S;
      // Fast at first, then slows down to settle in place
      const eased = 1 - Math.pow(1 - progress, 3);
      group.current.position.copy(move.from).multiplyScalar(1 - eased);
    }
  });

  useEffect(() => {
    if (scene) {
      // A model already seen comes back from the cache with the position of its
      // last visit: start from the origin so that it is centered the same way.
      scene.position.set(0, 0, 0);
      const box = new THREE.Box3().setFromObject(scene);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const delta = Math.min(1.0 / size.x, 1.0 / size.y, 1.0 / size.z);
      scene.scale.set(delta, delta, delta);

      const boundingSphere = new THREE.Sphere();
      box.getBoundingSphere(boundingSphere);
      const verticalOffset =
        boundingSphere.radius * delta * verticalOffsetRatio;

      scene.position.set(
        -center.x * delta,
        -center.y * delta - verticalOffset,
        -center.z * delta,
      );

      scene.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh && mesh.material) {
          const material = mesh.material as THREE.MeshStandardMaterial;
          material.metalness = 0;
          material.roughness = 1;
          material.transparent = true;
          if (material.map) {
            if (material.map.name.includes("Beto")) {
              material.color.set("#DDA0DD");
            }
          }
        }
      });
    }
  }, [scene, id, verticalOffsetRatio]);

  return (
    <group ref={group}>
      <primitive object={scene} scale={0.25} />
    </group>
  );
};

/**
 * Models already drawn and still in memory (see modelCache.ts): they show up in
 * place at once, without coming forward again.
 */
const seenModels = new Set<string>();

/**
 * How long a model may take to show before the loader appears: a quick one,
 * such as a model already seen during the visit, needs none.
 */
const LOADER_DELAY_MS = 150;

/**
 *  Component that renders a Pokémon page with a 3D model, description, and type information.
 * @param pokemonId The ID of the Pokémon to display.
 * @returns The Pokémon page with the 3D model, description, and type information.
 */
const Pokemon: React.FC<PokemonProps> = ({ pokemonId }) => {
  const pokemon = pokemonList.find((p) => p.id === parseInt(pokemonId));

  const pokemonName = pokemon
    ? pokemon.name.english
        .toLowerCase()
        .replace(/[\s.,']/g, "")
        .replace("♀", "F")
        .replace("♂", "M")
    : "";

  const modelPath = useMemo(
    () =>
      `${
        import.meta.env.BASE_URL
      }models/${pokemonName}/${pokemonName}.glb?v=${__BUILD_ID__}`,
    [pokemonName],
  );

  const cameraDistance = pokemon
    ? (POKEMON_CAMERA_DISTANCE[pokemon.id] ?? DEFAULT_CAMERA_DISTANCE)
    : DEFAULT_CAMERA_DISTANCE;
  const verticalOffsetRatio = pokemon
    ? (POKEMON_VERTICAL_OFFSET[pokemon.id] ?? DEFAULT_VERTICAL_OFFSET)
    : DEFAULT_VERTICAL_OFFSET;

  // The file name is lower case even for the Nidoran, whose models end with F or M
  // (GitHub Pages tells the two apart).
  // Only for an existing Pokémon: otherwise the browser would fetch models//.mp3.
  const audio = useMemo(
    () =>
      pokemonName
        ? new Audio(
            `${
              import.meta.env.BASE_URL
            }models/${pokemonName}/${pokemonName.toLowerCase()}.mp3?v=${__BUILD_ID__}`,
          )
        : null,
    [pokemonName],
  );
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [descriptionOpen, setDescriptionOpen] = React.useState(false);

  // The button shows when the cry plays, and the cry stops when the page changes.
  useEffect(() => {
    if (!audio) return;
    const start = () => setIsPlaying(true);
    const stop = () => setIsPlaying(false);
    audio.addEventListener("playing", start);
    audio.addEventListener("ended", stop);
    audio.addEventListener("pause", stop);
    return () => {
      audio.pause();
      audio.removeEventListener("playing", start);
      audio.removeEventListener("ended", stop);
      audio.removeEventListener("pause", stop);
      setIsPlaying(false);
    };
  }, [audio]);

  // The loader stands where the model will appear, and only once the model
  // has taken more than LOADER_DELAY_MS to show.
  const [loaderPhase, setLoaderPhase] = React.useState<
    "visible" | "closing" | "hidden"
  >("hidden");
  const [drawnPath, setDrawnPath] = React.useState<string | null>(null);
  const [failedPath, setFailedPath] = React.useState<string | null>(null);
  const modelDrawn = drawnPath === modelPath;
  const modelFailed = failedPath === modelPath && !modelDrawn;
  // Decided once per model, before the effect below marks it as seen
  const comesForward = useMemo(() => !seenModels.has(modelPath), [modelPath]);

  useEffect(() => {
    const evicted = keepModel(modelPath);
    if (evicted) seenModels.delete(evicted);
  }, [modelPath]);

  useEffect(() => {
    if (modelDrawn || modelFailed) return;
    const timer = setTimeout(() => setLoaderPhase("visible"), LOADER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [modelDrawn, modelFailed, modelPath]);

  useEffect(() => {
    if (!modelDrawn) return;
    seenModels.add(modelPath);
    // The loader fades out while the model comes forward
    setLoaderPhase((phase) => (phase === "visible" ? "closing" : phase));
  }, [modelDrawn, modelPath]);

  const backgroundPath = pokemon
    ? `${import.meta.env.BASE_URL}backgrounds/${
        pokemon.type[0] === "Normal" && pokemon.type[1]
          ? pokemon.type[1]
          : pokemon.type[0]
      }.webp`
    : null;

  // A background shows only once fully loaded and decoded, then fades in over
  // the previous one (or the dark base), which leaves once fully covered
  const [backgrounds, setBackgrounds] = React.useState<{ id: number; path: string }[]>([]);
  const nextBackgroundId = useRef(0);

  useEffect(() => {
    if (!backgroundPath) return;
    let cancelled = false;
    const image = new Image();
    image.src = backgroundPath;
    image
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        // A new id each time, so that coming back to a background fades it in again
        const id = nextBackgroundId.current++;
        setBackgrounds((layers) =>
          layers[layers.length - 1]?.path === backgroundPath
            ? layers
            : [...layers, { id, path: backgroundPath }],
        );
      });
    return () => {
      cancelled = true;
    };
  }, [backgroundPath]);

  if (!pokemon) {
    return (
      <div
        style={{
          width: "100%",
          height: "100vh",
          justifyContent: "center",
          alignItems: "center",
          display: "flex",
          flexDirection: "column",
        }}
      >
        The Pokémon does not exist
        <Link to="/">Go back to the Pokédex</Link>
      </div>
    );
  }

  return (
    <div id="pokemon-overlay">
      {backgrounds.map((layer) => (
        <div
          key={layer.id}
          className="pokemon-background"
          style={{ backgroundImage: `url(${layer.path})` }}
          // Once this one has faded in, the layers it covers leave the page
          onAnimationEnd={() =>
            setBackgrounds((layers) => layers.filter((other) => other.id >= layer.id))
          }
        />
      ))}
      {loaderPhase !== "hidden" && !modelFailed && (
        <Loader
          closing={loaderPhase === "closing"}
          onClosed={() => setLoaderPhase("hidden")}
        />
      )}
      {modelFailed && (
        <p className="model-failed" role="alert">
          The 3D model of {pokemon.name.english} could not be loaded. Reload the page to try again.
        </p>
      )}
      {/* On phones the description folds into a bar with the name, opened on demand;
          on wider screens it is always open and the toggle is hidden */}
      <div className={`pokemon-description${descriptionOpen ? " open" : ""}`}>
        <div className="description-head">
          <h2>{pokemon.name.english}</h2>
          <button
            type="button"
            className="description-toggle"
            aria-expanded={descriptionOpen}
            aria-controls="pokemon-details"
            aria-label={descriptionOpen ? "Hide the description" : "Show the description"}
            onClick={() => setDescriptionOpen((open) => !open)}
          >
            {/* Lucide "chevron-up" icon (ISC license) */}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m18 15-6-6-6 6" />
            </svg>
          </button>
        </div>
        <div id="pokemon-details" className="description-details">
          <p>Pokédex No. {pokemon.id}</p>
          <p>{pokemon.description}</p>
        </div>
      </div>
      <div className="pokemon-types">
        {pokemon.type.map((type) => (
          <PokemonType key={type} type={type} />
        ))}
      </div>
      <button
        type="button"
        className={`pokemon-cry${isPlaying ? " playing" : ""}`}
        onClick={() => {
          if (audio) {
            audio.currentTime = 0;
            audio.play().catch(() => setIsPlaying(false));
          }
        }}
        aria-label={`Play ${pokemon.name.english}'s cry`}
        title="Play cry"
      >
        {/* Lucide "volume-2" icon (ISC license): its two waves light up while the cry plays */}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z" />
          <path className="wave" d="M16 9a5 5 0 0 1 0 6" />
          <path className="wave wave-far" d="M19.364 18.364a9 9 0 0 0 0-12.728" />
        </svg>
      </button>

      <ModelErrorBoundary
        key={modelPath}
        onError={() => {
          setFailedPath(modelPath);
          // Forget the failure, so that coming back to this page tries again
          useGLTF.clear(modelPath);
        }}
      >
        <Canvas
          style={{
            background: "transparent",
            // Hidden until the model is in place, then faded in
            opacity: modelDrawn ? 1 : 0,
            transition: "opacity 150ms",
          }}
          shadows
          camera={{ position: [0, 0, cameraDistance] }}
        >
          <ambientLight intensity={1} />
          <directionalLight position={[-5, 5, 5]} intensity={2} castShadow />
          <directionalLight position={[5, 5, -5]} intensity={2} castShadow />
          <OrbitControls
            autoRotate={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}
            target={[0, 0, 0]}
            minDistance={2.5}
            maxDistance={8}
          />
          {/* A model still loading suspends the scene only: without this boundary,
              the page itself would wait, and the previous page would stay on screen */}
          <Suspense fallback={null}>
            <PokemonModel
              modelPath={modelPath}
              id={pokemon.id}
              verticalOffsetRatio={verticalOffsetRatio}
              comesForward={comesForward}
              onReady={() => setDrawnPath(modelPath)}
            />
          </Suspense>
        </Canvas>
      </ModelErrorBoundary>
      <Onboarding
        step="model"
        ready={modelDrawn}
        text={{
          mouse: `Drag to spin ${pokemon.name.english} around, scroll to zoom in.`,
          touch: `Swipe to spin ${pokemon.name.english} around, pinch to zoom in.`,
        }}
        button="Let's go"
      />
    </div>
  );
};

export default Pokemon;
