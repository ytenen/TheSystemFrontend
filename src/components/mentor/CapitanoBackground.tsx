import { useEffect, useRef } from "react";
import { mentorAsset } from "./mentorCatalog";
import { startEnvironmentMotion } from "./capitanoEnvironment";
import "./MentorScene.css";

export function CapitanoBackground() {
    const imageRef = useRef<HTMLImageElement>(null);
    const environmentRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const image = imageRef.current;
        const layer = environmentRef.current;
        if (image && layer) return startEnvironmentMotion(image, layer);
    }, []);

    return (
        <div className="capitano-background" aria-hidden="true">
            <div className="capitano-mentor__portrait">
                <img ref={imageRef} className="capitano-mentor__art" src={mentorAsset("capitano-wide.webp")} alt="" />
                <div ref={environmentRef} className="capitano-mentor__environment" />
                <div className="capitano-mentor__breath">{Array.from({ length: 7 }, (_, index) => <i key={index} />)}</div>
                <div className="capitano-mentor__light" />
                <div className="capitano-mentor__snow">{Array.from({ length: 34 }, (_, index) => <i key={index} />)}</div>
            </div>
        </div>
    );
}
