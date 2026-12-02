; Windows installer: copies VoxChain.vst3 into the standard VST3 folder.
#define AppVersion "1.0.0"

[Setup]
AppId={{6C1E2B57-6E0B-4C8D-9B1F-3A7D2E5C9A11}
AppName=VoxChain
AppVersion={#AppVersion}
AppPublisher=VoxChain
DefaultDirName={commoncf64}\VST3
DisableDirPage=yes
DisableProgramGroupPage=yes
Uninstallable=yes
UninstallFilesDir={commonappdata}\VoxChain
OutputBaseFilename=VoxChain-Setup
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=admin
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "ukrainian"; MessagesFile: "compiler:Languages\Ukrainian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "..\dist\VoxChain.vst3\*"; DestDir: "{commoncf64}\VST3\VoxChain.vst3"; Flags: recursesubdirs createallsubdirs ignoreversion

[Messages]
ukrainian.FinishedLabel=VoxChain встановлено в C:\Program Files\Common Files\VST3. У FL Studio відкрий Options > Manage plugins і натисни Find installed plugins.
