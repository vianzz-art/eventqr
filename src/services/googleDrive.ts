export interface DriveFolderResult {
  rootFolderId: string;
  qrFolderId: string;
  paymentFolderId: string;
  exportsFolderId: string;
}

export async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  let query = `name = '${name}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    query += ` and '${parentId}' in parents`;
  }

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    const err = await searchRes.text();
    throw new Error(`Drive search error: ${err}`);
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // Create folder
  const metadata: any = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    throw new Error(`Gagal membuat folder Drive: ${err}`);
  }

  const createData = await createRes.json();
  return createData.id;
}

export async function setupDriveStructure(accessToken: string, eventName?: string): Promise<DriveFolderResult> {
  const rootName = eventName ? `EVENT - ${eventName}` : 'EVENT SYSTEM';
  const rootFolderId = await findOrCreateFolder(accessToken, rootName);
  const qrFolderId = await findOrCreateFolder(accessToken, 'QR CODES', rootFolderId);
  const paymentFolderId = await findOrCreateFolder(accessToken, 'PAYMENT PROOFS', rootFolderId);
  const exportsFolderId = await findOrCreateFolder(accessToken, 'EXPORTS', rootFolderId);

  return { rootFolderId, qrFolderId, paymentFolderId, exportsFolderId };
}

export async function uploadQrCodeImage(
  accessToken: string,
  folderId: string,
  registrationId: string,
  dataUrl: string
): Promise<string> {
  const base64Data = dataUrl.split(',')[1];
  const binaryBlob = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
  const filename = `${registrationId}.png`;

  const metadata = {
    name: filename,
    mimeType: 'image/png',
    parents: [folderId],
  };

  const boundary = 'foo_bar_baz_qr_upload';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody = new Blob(
    [
      delimiter,
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(metadata),
      delimiter,
      'Content-Type: image/png\r\n',
      'Content-Transfer-Encoding: base64\r\n\r\n',
      base64Data,
      closeDelimiter,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gagal upload QR ke Drive: ${err}`);
  }

  const data = await res.json();
  return data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`;
}
