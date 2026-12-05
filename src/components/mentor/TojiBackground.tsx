import { useEffect, useRef } from "react";
import { mentorAsset } from "./mentorCatalog";
import { startRainMotion } from "./tojiRain";
import "./TojiBackground.css";

export function TojiBackground() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (canvas) return startRainMotion(canvas);
    }, []);

    return (
        <div className="toji-background" aria-hidden="true">
            <div className="toji-background__stage">
                <img className="toji-background__art" src={mentorAsset("toji.jpg")} alt="" />
                <canvas ref={canvasRef} className="toji-background__rain" />
            </div>
        </div>
    );
}
