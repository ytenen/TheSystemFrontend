import { useEffect, useRef } from "react";
import { useI18n } from "../../i18n/i18n";
import { MENTOR_IDS } from "../../utils/mentorPreference";
import type { MentorChoice } from "../../utils/mentorPreference";
import { MENTORS, mentorAsset } from "./mentorCatalog";
import { SystemButton } from "../ui/SystemButton/SystemButton";
import "./MentorPicker.css";

interface Props {
    choice: MentorChoice | null;
    onSelect: (choice: MentorChoice) => void;
    onCancel: () => void;
}

export function MentorPicker({ choice, onSelect, onCancel }: Props) {
    const { t } = useI18n();
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const element = dialog.current;
        if (element && !element.open) element.showModal();
        return () => { if (element?.open) element.close(); };
    }, []);

    return (
        <dialog ref={dialog} className="mentor-picker" aria-labelledby="mentor-picker-title"
            onCancel={event => { event.preventDefault(); onCancel(); }}>
            <header className="mentor-picker__header">
                <span>{t("app.system")}</span>
                <h2 id="mentor-picker-title">{t("mentor.choose")}</h2>
                <p>{t("mentor.description")}</p>
            </header>
            <div className="mentor-picker__cards">
                {MENTOR_IDS.map(id => (
                    <button key={id} type="button" className="mentor-picker__card" data-option={id}
                        aria-pressed={choice === id} onClick={() => onSelect(id)}>
                        <img src={mentorAsset(MENTORS[id].image)} alt="" />
                        <strong>{t(MENTORS[id].name)}</strong>
                        <span>{t(MENTORS[id].theme)}</span>
                    </button>
                ))}
            </div>
            <div className="mentor-picker__actions">
                <SystemButton type="button" aria-pressed={choice === "none"} onClick={() => onSelect("none")}>
                    {t("mentor.none")}
                </SystemButton>
                <SystemButton type="button" onClick={onCancel}>
                    {t(choice === null ? "mentor.later" : "mentor.cancel")}
                </SystemButton>
            </div>
        </dialog>
    );
}
