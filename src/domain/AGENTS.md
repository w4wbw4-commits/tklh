# src/domain
- Visitor idea files reach storage only through the `vision-upload` function (server-chosen path, one-file signed ticket via `storageService.uploadVisionRef`); the bucket has no client insert policy, so guests upload without a general write permission.
