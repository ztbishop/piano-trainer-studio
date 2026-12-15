// Shared by isolated browser checks. Keep MXL as the original bytes for OSMD.
export async function fixture(fileName) {
    const response = await fetch(new URL(fileName, import.meta.url));
    if (!response.ok) throw Error(fileName + ' HTTP ' + response.status);
    const [name, fileType] = fileName.split('.');
    const rawData = fileType === 'mxl' ? await response.arrayBuffer() : await response.text();
    return {fileName, fileType, rawData, title: name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ')};
}
