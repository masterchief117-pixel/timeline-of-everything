# The Timeline of Everything - Architectural Rules

## Scope and quality
- Keep every file focused on one responsibility; do not mix unrelated concerns.
- Change or create files only within the exact scope of the current prompt.
- Never move, rename, or delete existing files unless the prompt explicitly requires it.
- Prefer small, explicit, maintainable implementations over abstractions and shortcut fixes.
- Do not introduce frameworks or external libraries unless explicitly requested.

## Tech stack
- Use Vanilla PHP 8+ on XAMPP Apache with MariaDB/MySQL.
- Use Vanilla HTML5, CSS3, and Vanilla ES6+ JavaScript.
- No framework, package, build tool, or external runtime dependency is allowed by default.

## PHP and database
- Put the PDO database connection exclusively in `config/database.php`.
- Always use PDO with prepared statements; never use `mysqli`.
- Never interpolate or concatenate user or application values into SQL.
- Keep SQL queries out of HTML/view files.
- Escape PHP-rendered output with `htmlspecialchars()`.
- Validate and sanitize request input at the API boundary before use.

## API
- Place API endpoints in `api/`.
- Return success JSON as `{ "status": "ok", "data": ... }`.
- Return error JSON as `{ "status": "error", "message": ... }`.
- Use HTTP status codes and PHP `header()` consistently for JSON responses.
- Never expose raw exceptions, credentials, SQL, or stack traces in responses.

## Frontend
- Escape dynamic JavaScript output with `textContent`; never use it as executable HTML.
- Drive dynamic era colors exclusively through `:root` CSS custom properties:
  `--bg-color`, `--text-color`, and `--accent-color`.
- Keep interactive mini-demos isolated as ES6 modules in `assets/js/demos/`.
- Use semantic HTML, responsive CSS, and accessible controls and labels.
