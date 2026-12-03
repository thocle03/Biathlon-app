export function getFirstName(fullName?: string | null): string {
    if (!fullName) return '';
    return fullName.trim().split(/\s+/)[0] || fullName;
}

