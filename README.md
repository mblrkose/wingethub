# PackageHub

![PackageHub Interface Preview](preview.png)

PackageHub is a web-based graphical interface for the Windows Package Manager (Winget). It allows users to search, discover, and batch-install Windows software from a unified dashboard.

## Features

* Search and Discover: Browse a database of Winget packages with real-time filtering.
* Batch Installation: Add multiple applications to your queue and generate a single PowerShell script to install them all at once.
* Category Filtering: Quickly find packages across various categories like Development, Browsers, Media, Gaming, Utilities, and more.
* Clean Interface: A fast, modern interface built with standard HTML, CSS, and JavaScript.

## How to Use

1. Search for a package using the search bar or browse by categories.
2. Click the plus button next to any app to add it to your installation queue.
3. Once you have selected all desired packages, click the Generate Script button.
4. Copy the generated installation command.
5. Open PowerShell on your Windows machine and paste the command to begin the batch installation.

## Deployment

This project is fully static. No build process or backend server is required. To deploy, simply host the files on any static hosting provider such as Netlify, Vercel, or GitHub Pages.
