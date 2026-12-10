!macro customInstall
  CreateDirectory "$SMPROGRAMS\Luma Music"
  CreateShortCut "$SMPROGRAMS\Luma Music\Luma Music（系统兼容模式）.lnk" "$INSTDIR\Luma Music.exe" "--system-sandbox-compat"
  CreateShortCut "$INSTDIR\Luma Music（系统兼容模式）.lnk" "$INSTDIR\Luma Music.exe" "--system-sandbox-compat"
  CreateShortCut "$SMPROGRAMS\Luma Music\卸载 Luma Music.lnk" "$INSTDIR\${UNINSTALL_FILENAME}"
  CreateShortCut "$INSTDIR\卸载 Luma Music.lnk" "$INSTDIR\${UNINSTALL_FILENAME}"
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\Luma Music\Luma Music（系统兼容模式）.lnk"
  Delete "$INSTDIR\Luma Music（系统兼容模式）.lnk"
  Delete "$SMPROGRAMS\Luma Music\卸载 Luma Music.lnk"
  Delete "$INSTDIR\卸载 Luma Music.lnk"
!macroend
