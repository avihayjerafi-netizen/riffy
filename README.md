# Riff Vision Session · Railway

להתקנה בפרויקט קיים עם אותו שרת אפשר להחליף רק את public/index.html. לפריסה מלאה יש להעלות את תוכן הארכיון לשורש המאגר, כולל תיקיית public. שמרו על הגדרות הסביבה הקיימות. בדיקת תקינות זמינה בנתיב /health. לניתוח בדפדפן בחרו קובץ שמע באורך עד 12 דקות.

# Riff Vision – experimental authorized YouTube import
Deploy repository root using Railway Dockerfile. Set PORT=3000 and target port 3000. Set ENABLE_YOUTUBE_IMPORT=1 only for authorized testing consistent with YouTube terms. No API key. One import at a time; 12 minute player limit; temporary audio deleted after processing. Do not enable publicly without authentication, rate limits and appropriate permissions. YouTube may block cloud IPs. Browser analysis remains unchanged. /health returns OK. HTML revalidates cache.

Node runtime explicitly enabled. HTTP 429 triggers a five-minute server cooldown; no automatic retries. Rebuild Docker image without cache to refresh yt-dlp if needed.
