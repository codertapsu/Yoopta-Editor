import { createPortal } from 'react-dom';

import { mentionMenu } from '../editor/mention-suggestion';
import { useStore } from '../store';

/**
 * The @mention list, docked just above the keyboard dock instead of floating
 * at the caret, which jumps around while the keyboard animates. A press keeps
 * focus; the CLICK selects, so a finger that starts scrolling the list never
 * picks a name by accident.
 */
export function SuggestionList({ bottom }: { bottom: number }) {
  const menu = useStore(mentionMenu);
  if (!menu.open) return null;

  return createPortal(
    <ul className="suggest" role="listbox" aria-label="Nhắc tên" style={{ bottom }}>
      {menu.items.map((member, index) => (
        <li key={member.id} role="option" aria-selected={index === menu.index}>
          <button
            type="button"
            onPointerDown={(event) => event.preventDefault()}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => menu.select?.(member)}>
            <span className="suggest__avatar" aria-hidden="true">
              {member.label.split(' ').at(-1)?.charAt(0)}
            </span>
            {member.label}
          </button>
        </li>
      ))}
    </ul>,
    document.body,
  );
}
