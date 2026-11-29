export interface Member {
  id: string;
  label: string;
}

/** Sample people to mention — Vietnamese names with spaces and diacritics. */
export const MEMBERS: Member[] = [
  { id: 'u-an', label: 'Nguyễn Văn An' },
  { id: 'u-binh', label: 'Trần Thị Bình' },
  { id: 'u-cuong', label: 'Lê Hoàng Cường' },
  { id: 'u-duc', label: 'Phạm Minh Đức' },
  { id: 'u-nhung', label: 'Võ Thị Hồng Nhung' },
  { id: 'u-viet', label: 'Đặng Quốc Việt' },
  { id: 'u-huong', label: 'Bùi Thu Hương' },
  { id: 'u-ngoc', label: 'Ngô Bảo Ngọc' },
];

/** Diacritics off, đ → d, lower case: "duc" and "Đức" both match "Phạm Minh Đức". */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export function matchMembers(query: string): Member[] {
  const wanted = fold(query.trim());
  return wanted ? MEMBERS.filter((member) => fold(member.label).includes(wanted)) : MEMBERS;
}
