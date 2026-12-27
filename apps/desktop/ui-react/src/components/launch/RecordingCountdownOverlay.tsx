import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export function RecordingCountdownOverlay() {
	const [value, setValue] = useState(() => {
		const initialValue = Number(new URLSearchParams(window.location.search).get("value"));
		return Number.isInteger(initialValue) && initialValue >= 0 && initialValue <= 3
			? initialValue
			: 0;
	});

	useEffect(() => {
		let unlisten: (() => void) | undefined;
		let cancelled = false;
		void import("@tauri-apps/api/event").then(({ listen }) =>
			listen<number>("recording-countdown", (event) => {
				setValue(event.payload);
			}).then((stop) => {
				if (cancelled) stop();
				else unlisten = stop;
			}),
		);
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, []);

	return (
		<div
			className="fixed inset-0 flex items-center justify-center overflow-hidden bg-transparent"
			aria-live="assertive"
			aria-atomic="true"
			aria-label={value > 0 ? `Recording starts in ${value}` : "Recording starting"}
			style={{ pointerEvents: "none" }}
		>
			<AnimatePresence mode="wait">
				{value > 0 && (
					<motion.div
						key={value}
						initial={{ opacity: 0, scale: 0.82 }}
						animate={{ opacity: 1, scale: 1 }}
						exit={{ opacity: 0, scale: 1.08 }}
						transition={{ duration: 0.18, ease: "easeOut" }}
						className="flex h-[180px] w-[180px] items-center justify-center rounded-[26px] border border-white/[0.08] bg-black/[0.76] text-white shadow-[0_18px_70px_rgba(0,0,0,0.38)] backdrop-blur-md"
						aria-hidden="true"
					>
						<span className="select-none text-[96px] font-bold leading-none tabular-nums tracking-[-0.065em]">
							{value}
						</span>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
