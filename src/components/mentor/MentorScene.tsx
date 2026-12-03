import { useState } from "react";
import { useI18n } from "../../i18n/i18n";
import type { MentorId } from "../../utils/mentorPreference";
import { MENTORS, mentorAsset } from "./mentorCatalog";
import { SystemButton } from "../ui/SystemButton/SystemButton";
import "./MentorScene.css";

function Particles({ count }: { count: number }) {
    return Array.from({ length: count }, (_, index) => <i key={index} />);
}

/** Original animation layers, without the prototype quote panels and scripts. */
export function MentorScene({ id }: { id: MentorId }) {
    const { t } = useI18n();
    const [paused, setPaused] = useState(false);
    const mentor = MENTORS[id];
    const name = t(mentor.name);

    return (
        <section className="mentor-panel" aria-label={t("mentor.current")}>
            <div className="mentor-panel__heading">
                <span>{t("mentor.current")}</span>
                <h2>{name}</h2>
            </div>
            <div className={id + "-mentor mentor-scene"} data-paused={paused}>
                {id === "caesar" && (
                    <div className="caesar-mentor__scene">
                        <div className="caesar-mentor__portrait">
                            <img className="caesar-mentor__art" src={mentorAsset(mentor.image)} alt={name} />
                            {!paused && <img className="caesar-mentor__blink" src={mentorAsset("caesar-blink.png")} alt="" aria-hidden="true" />}
                        </div>
                        <div className="caesar-mentor__light" aria-hidden="true" />
                        <div className="caesar-mentor__dust" aria-hidden="true"><Particles count={6} /></div>
                    </div>
                )}
                {id === "capitano" && (
                    <div className="capitano-mentor__scene">
                        <div className="capitano-mentor__portrait">
                            <img className="capitano-mentor__art" src={mentorAsset(mentor.image)} alt={name} />
                            <div className="capitano-mentor__breath" aria-hidden="true"><Particles count={7} /></div>
                            <div className="capitano-mentor__light" aria-hidden="true" />
                            <div className="capitano-mentor__snow" aria-hidden="true"><Particles count={34} /></div>
                        </div>
                    </div>
                )}
                {id === "cha" && (
                    <div className="cha-mentor__scene">
                        <div className="cha-mentor__portrait">
                            <img className="cha-mentor__art" src={mentorAsset(mentor.image)} alt={name} />
                            <div className="cha-mentor__breathe" aria-hidden="true" />
                            <div className="cha-mentor__blink" aria-hidden="true" />
                        </div>
                    </div>
                )}
            </div>
            <div className="mentor-panel__footer">
                <SystemButton type="button" aria-pressed={paused} onClick={() => setPaused(value => !value)}>
                    {t(paused ? "mentor.resume" : "mentor.pause")}
                </SystemButton>
            </div>
        </section>
    );
}
