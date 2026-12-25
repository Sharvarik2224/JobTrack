# JobTrack
## Publish
1. Create a GitHub repository and upload the contents of this folder.
2. Settings > Pages > Deploy from a branch > main / root.
## Connect Google Drive
1. In Google Cloud Console create a project and enable **Google Drive API**.
2. Configure the OAuth consent screen (External), add the scope `drive.file`, and add your Gmail as a test user.
3. Create an OAuth Client ID of type **Web application**.
4. Authorized JavaScript origin: `https://YOURNAME.github.io` (origin only, no repository path).
5. Paste the Client ID into `js/config.js`. Never add the client secret.
## Notes
- Data is per browser and address. Export backups regularly.
- Deleting a resume moves it to Drive trash.
- Google access lasts about an hour and is kept in memory only, so reconnect after a refresh.
