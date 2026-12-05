"""Progressive user XP and level calculation helpers.

Each subsequent level requires 50 XP more than the previous one:
- Level 1 -> 2: 100 XP (total 100)
- Level 2 -> 3: 150 XP (total 250)
- Level 3 -> 4: 200 XP (total 450)
- Level 4 -> 5: 250 XP (total 700)
"""

BASE_LEVEL_STEP_XP = 100
LEVEL_STEP_INCREMENT_XP = 50

XP_REWARD_CREATE_LISTING = 25
XP_REWARD_COMPLETE_LISTING = 50
XP_REWARD_COMPLETE_MATCH = 75


def xp_required_for_step(level: int) -> int:
    """XP needed to advance from `level` to `level + 1`."""
    safe_level = max(1, int(level))
    return BASE_LEVEL_STEP_XP + (safe_level - 1) * LEVEL_STEP_INCREMENT_XP


def compute_level_info(total_xp: int | None) -> dict[str, int]:
    """Compute current level and progress toward the next level from total XP."""
    xp = max(0, int(total_xp or 0))
    level = 1
    level_xp_start = 0

    while True:
        step = xp_required_for_step(level)
        if xp < level_xp_start + step:
            xp_in_level = xp - level_xp_start
            progress = min(99, max(0, (xp_in_level * 100) // step)) if xp_in_level > 0 else 0
            return {
                "xp": xp,
                "points": xp,
                "level": level,
                "level_xp_start": level_xp_start,
                "next_level_xp": level_xp_start + step,
                "xp_in_level": xp_in_level,
                "xp_needed_for_next": step,
                "level_progress_percent": progress,
            }
        level_xp_start += step
        level += 1
