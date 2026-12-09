import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  chunkText,
  createDefaultRagDocument,
  extractTextFromBuffer,
} from '@/lib/rag';
import { 
  getRagDocument, 
  saveRagDocument, 
  listRagDocuments,   // 👈 Naya import
  deleteRagDocument   // 👈 Naya import
} from '@/lib/server-store';
import { RagDocument } from '@/lib/types';

// GET: Fetch list of all documents
export async function GET() {
  try {
    const documents = await listRagDocuments();
    return NextResponse.json({ documents });
  } catch (error) {
    console.error('Get documents error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch documents.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: 'No PDF file provided.' },
          { status: 400 }
        );
      }

      const allowedExtensions = ['.pdf', '.txt', '.md', '.csv', '.json'];
      const extension = file.name
        .slice(file.name.lastIndexOf('.'))
        .toLowerCase();

      if (!allowedExtensions.includes(extension)) {
        return NextResponse.json(
          { error: 'Unsupported file type.' },
          { status: 400 }
        );
      }

      const maxFileSize = 10 * 1024 * 1024;

      if (file.size > maxFileSize) {
        return NextResponse.json(
          { error: 'File size must be 10 MB or less.' },
          { status: 400 }
        );
      }

      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const extractedText = extractTextFromBuffer(buffer, file.name);
      const chunks = chunkText(extractedText);

      const doc: RagDocument = {
        id: `doc-${crypto.randomUUID()}`,
        filename: file.name,
        sizeBytes: file.size,
        chunkCount: chunks.length,
        embeddingDim: 384,
        chunks,
        uploadedAt: new Date().toISOString(),
      };

      await saveRagDocument(doc);

      return NextResponse.json({
        document: {
          id: doc.id,
          filename: doc.filename,
          sizeBytes: doc.sizeBytes,
          chunkCount: doc.chunkCount,
          embeddingDim: doc.embeddingDim,
          uploadedAt: doc.uploadedAt,
        },
      });
    }

    const defaultDoc = createDefaultRagDocument();
    await saveRagDocument(defaultDoc);

    return NextResponse.json({
      document: {
        id: defaultDoc.id,
        filename: defaultDoc.filename,
        sizeBytes: defaultDoc.sizeBytes,
        chunkCount: defaultDoc.chunkCount,
        embeddingDim: defaultDoc.embeddingDim,
        uploadedAt: defaultDoc.uploadedAt,
      },
    });
  } catch (error) {
    console.error('Document upload error:', error);
    return NextResponse.json(
      { error: 'Failed to parse and index document.' },
      { status: 500 }
    );
  }
}

// DELETE: Remove a document by ID
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 });
    }

    const success = await deleteRagDocument(id);
    if (!success) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete document error:', error);
    return NextResponse.json(
      { error: 'Failed to delete document.' },
      { status: 500 }
    );
  }
}