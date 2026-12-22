/**
 * Importing React and the slider CSS.
 */
import React from "react";
import { useParams, Link } from "react-router-dom";
import "../css/slider.css";

import arrowRight from "../assets/pokedex/pokedexArrowRight.png";
import arrowLeft from "../assets/pokedex/pokedexArrowLeft.png";

/**
 * Props for the Slider component.
 */
interface SliderProps {
  direction: "left" | "right";
}

/**
 * Slider component that displays a left or right arrow to navigate between Pokémon.
 * Uses the URL parameter to determine the current Pokémon ID.
 */
const Slider: React.FC<SliderProps> = ({ direction }) => {
  const { pokemonId } = useParams<{ pokemonId: string }>();
  const newId = parseInt(pokemonId || "0") + (direction === "left" ? -1 : 1);

  return (
    <div
      style={{ cursor: "pointer" }}
      id="slider"
      className={`slider-${direction}`}
    >
      <Link
        to={`/${newId}`}
        aria-label={direction === "left" ? "Previous Pokémon" : "Next Pokémon"}
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <img
          src={direction === "left" ? arrowLeft : arrowRight}
          alt=""
        />
      </Link>
    </div>
  );
};

export default Slider;
