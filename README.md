# PackageHub — Universal Windows Package Manager

![PackageHub Preview](preview.png)

PackageHub is a modern web-based graphical interface for Windows software discovery and installation. It aggregates over **25,000+ packages** from both **Winget** and **Chocolatey** into a single, unified dashboard.

## ✨ Features

- **Multi-Source Aggregator**: Seamlessly search across Winget and Chocolatey catalogs.
- **Batch Installation**: Queue up multiple apps and generate a single, optimized PowerShell script.
- **Smart Fallback**: Generated scripts automatically handle installation from multiple sources if one is unavailable.
- **Category Filtering**: Navigate through 10+ software categories (Development, Media, Browsers, etc.).
- **Zero Configuration**: Fast, responsive, and lightweight.

## 🚀 How to Use

### Local Development
1. Clone the repository.
2. Install dependencies (optional, for the backend proxy):
   ```bash
   npm install
   ```
3. Start the backend server:
   ```bash
   node server.js
   ```
4. Open the application using **Live Server** (VS Code) or by visiting `http://localhost:3000`.

### Using the Hub
1. Search for software or browse categories.
2. Click **+** to add packages to your installation queue.
3. Click **Generate Script** to get your custom PowerShell command.
4. Run the command in an administrative PowerShell terminal.

## ☁️ Deployment

### Netlify (Recommended)
This project is optimized for Netlify. The included `netlify.toml` handles the Chocolatey API proxying automatically.
1. Connect your repository to Netlify.
2. Ensure `data/chocolatey-cache.json` is updated by running `node scripts/fetch-chocolatey.js`.
3. Deploy!

## 🛠️ Tech Stack
- **Frontend**: Vanilla JS, HTML5, Modern CSS (Glassmorphism design).
- **Backend**: Node.js (Proxy for Chocolatey OData API).
- **Data**: Static aggregation from Winstall (Winget) and Chocolatey Community API.

---
Built by [Mustafa Köse](https://mustafakose.netlify.app)
